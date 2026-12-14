import uuid

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from lens import ratelimit
from lens.app import app
from lens.auth.session import SESSION_COOKIE, create_session
from lens.db import Base, get_db
from lens.models import AuthSession, Profile
from lens.routes import auth as auth_routes


@pytest.fixture
def db_session():
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(engine, tables=[Profile.__table__, AuthSession.__table__])
    factory = sessionmaker(bind=engine, expire_on_commit=False)
    session = factory()
    try:
        yield session
    finally:
        session.close()
        engine.dispose()


@pytest.fixture
def client(db_session):
    def override_get_db():
        yield db_session

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


@pytest.fixture
def fake_auth():
    class FakeAuth:
        def recover(self, email):
            return {}

    app.dependency_overrides[auth_routes.get_auth] = lambda: FakeAuth()
    yield
    app.dependency_overrides.pop(auth_routes.get_auth, None)


def test_security_headers_and_request_id(client):
    res = client.get("/api/auth/me", headers={"X-Request-Id": "abc123"})

    assert res.status_code == 401
    assert res.headers["X-Request-Id"] == "abc123"
    assert res.headers["X-Content-Type-Options"] == "nosniff"
    assert res.headers["X-Frame-Options"] == "DENY"
    assert res.headers["Cache-Control"] == "no-store"


def test_request_id_is_generated_when_missing(client):
    res = client.get("/api/auth/me")
    assert res.headers["X-Request-Id"]


def test_cross_origin_post_is_rejected(client):
    res = client.post(
        "/api/auth/recover",
        json={"email": "a@example.com"},
        headers={"Origin": "https://evil.example"},
    )
    assert res.status_code == 403
    assert res.json()["detail"] == "origin_not_allowed"


def test_allowed_origin_post_passes(client, fake_auth):
    res = client.post(
        "/api/auth/recover",
        json={"email": "a@example.com"},
        headers={"Origin": "http://localhost:5173"},
    )
    assert res.status_code == 200


def test_auth_rate_limit(client, fake_auth, monkeypatch):
    monkeypatch.setattr(ratelimit, "_auth_limiter", ratelimit.RateLimiter(1, burst=1))

    first = client.post("/api/auth/recover", json={"email": "a@example.com"})
    second = client.post("/api/auth/recover", json={"email": "a@example.com"})

    assert first.status_code == 200
    assert second.status_code == 429
    assert second.json()["detail"] == "too_many_requests"


def test_expired_sessions_are_purged_on_login(client, db_session):
    from datetime import UTC, datetime, timedelta

    user = Profile(id=uuid.uuid4(), display_name="a@example.com")
    db_session.add(user)
    db_session.add(
        AuthSession(
            user_id=user.id,
            token_hash="deadbeef",
            expires_at=datetime.now(UTC) - timedelta(days=1),
        )
    )
    db_session.commit()

    create_session(db_session, user.id)

    remaining = db_session.query(AuthSession).all()
    assert all(row.token_hash != "deadbeef" for row in remaining)
    assert len(remaining) == 1


def test_logout_clears_session_cookie(client, db_session):
    user = Profile(id=uuid.uuid4(), display_name="a@example.com")
    db_session.add(user)
    db_session.commit()
    token = create_session(db_session, user.id)
    client.cookies.set(SESSION_COOKIE, token)

    res = client.post("/api/auth/logout")

    set_cookie = res.headers.get("set-cookie", "")
    assert "ss_session=" in set_cookie
    assert "Max-Age=0" in set_cookie or "expires" in set_cookie.lower()
