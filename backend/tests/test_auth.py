import uuid
from datetime import UTC, datetime, timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from lens.app import app
from lens.auth import session as session_module
from lens.auth.session import SESSION_COOKIE, create_session, hash_token, resolve_session
from lens.db import Base, get_db
from lens.models import AuthSession, Profile


@pytest.fixture
def db_session():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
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


def _make_user(db_session) -> Profile:
    profile = Profile(id=uuid.uuid4(), display_name="user@example.com")
    db_session.add(profile)
    db_session.commit()
    return profile


def test_create_and_resolve_session(db_session):
    user = _make_user(db_session)
    token = create_session(db_session, user.id)

    resolved = resolve_session(db_session, token)
    assert resolved is not None and resolved.id == user.id

    stored = db_session.query(AuthSession).one()
    assert stored.token_hash == hash_token(token)
    assert stored.token_hash != token


def test_expired_session_is_rejected(db_session):
    user = _make_user(db_session)
    token = create_session(db_session, user.id)
    row = db_session.query(AuthSession).one()
    row.expires_at = datetime.now(UTC) - timedelta(seconds=1)
    db_session.commit()

    assert resolve_session(db_session, token) is None


def test_revoked_session_is_rejected(db_session):
    user = _make_user(db_session)
    token = create_session(db_session, user.id)
    session_module.revoke_session(db_session, token)

    assert resolve_session(db_session, token) is None


def test_me_requires_session(client):
    res = client.get("/api/auth/me")
    assert res.status_code == 401


def test_me_returns_user_with_cookie(client, db_session):
    user = _make_user(db_session)
    token = create_session(db_session, user.id)

    client.cookies.set(SESSION_COOKIE, token)
    res = client.get("/api/auth/me")

    assert res.status_code == 200
    assert res.json()["id"] == str(user.id)


def test_logout_revokes_session(client, db_session):
    user = _make_user(db_session)
    token = create_session(db_session, user.id)

    client.cookies.set(SESSION_COOKIE, token)
    res = client.post("/api/auth/logout")
    assert res.status_code == 200

    assert resolve_session(db_session, token) is None
    res = client.get("/api/auth/me")
    assert res.status_code == 401


def test_login_rejects_bad_credentials(client, monkeypatch):
    from lens.auth.supabase import AuthError
    from lens.routes import auth as auth_routes

    class FakeAuth:
        def sign_in(self, email, password):
            raise AuthError(400, "Invalid login credentials")

    app.dependency_overrides[auth_routes.get_auth] = lambda: FakeAuth()
    try:
        res = client.post("/api/auth/login", json={"email": "a@example.com", "password": "wrongpass"})
    finally:
        app.dependency_overrides.pop(auth_routes.get_auth, None)

    assert res.status_code == 401


def test_login_sets_session_cookie(client, db_session):
    from lens.routes import auth as auth_routes

    user_id = uuid.uuid4()

    class FakeAuth:
        def sign_in(self, email, password):
            return {"access_token": "tok"}

        def get_user(self, access_token):
            return {"id": str(user_id), "email": "a@example.com"}

    app.dependency_overrides[auth_routes.get_auth] = lambda: FakeAuth()
    try:
        res = client.post("/api/auth/login", json={"email": "a@example.com", "password": "supersecret"})
    finally:
        app.dependency_overrides.pop(auth_routes.get_auth, None)

    assert res.status_code == 200
    assert SESSION_COOKIE in res.cookies
    assert db_session.get(Profile, user_id) is not None


def test_reset_updates_password(client):
    from lens.routes import auth as auth_routes

    seen = {}

    class FakeAuth:
        def update_password(self, access_token, password):
            seen["token"] = access_token
            seen["password"] = password
            return {}

    app.dependency_overrides[auth_routes.get_auth] = lambda: FakeAuth()
    try:
        res = client.post(
            "/api/auth/reset", json={"access_token": "recovery-token", "password": "newpassword1"}
        )
    finally:
        app.dependency_overrides.pop(auth_routes.get_auth, None)

    assert res.status_code == 200
    assert seen == {"token": "recovery-token", "password": "newpassword1"}


def test_reset_rejects_short_password(client):
    res = client.post("/api/auth/reset", json={"access_token": "recovery-token", "password": "short"})
    assert res.status_code == 422


def _override_auth(fake):
    from lens.routes import auth as auth_routes

    app.dependency_overrides[auth_routes.get_auth] = lambda: fake
    return lambda: app.dependency_overrides.pop(auth_routes.get_auth, None)


def test_register_reports_existing_account(client):
    class FakeAuth:
        def sign_up(self, email, password):
            # Supabase's obfuscated response for an already confirmed user.
            return {"user": {"id": "existing-id", "identities": []}}

    restore = _override_auth(FakeAuth())
    try:
        res = client.post("/api/auth/register", json={"email": "a@example.com", "password": "supersecret"})
    finally:
        restore()

    assert res.status_code == 409
    assert res.json()["detail"] == "email_already_registered"


def test_register_maps_already_registered_422(client):
    from lens.auth.supabase import AuthError

    class FakeAuth:
        def sign_up(self, email, password):
            raise AuthError(422, "User already registered")

    restore = _override_auth(FakeAuth())
    try:
        res = client.post("/api/auth/register", json={"email": "a@example.com", "password": "supersecret"})
    finally:
        restore()

    assert res.status_code == 409
    assert res.json()["detail"] == "email_already_registered"


def test_register_success_sends_confirmation(client):
    class FakeAuth:
        def sign_up(self, email, password):
            return {"user": {"id": "new-id", "identities": [{"provider": "email"}]}}

    restore = _override_auth(FakeAuth())
    try:
        res = client.post("/api/auth/register", json={"email": "a@example.com", "password": "supersecret"})
    finally:
        restore()

    assert res.status_code == 200
    assert res.json() == {"status": "confirmation_sent", "user_id": "new-id"}
