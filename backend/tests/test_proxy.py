import uuid

import httpx
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from lens.app import app
from lens.auth.session import SESSION_COOKIE, create_session
from lens.db import Base, get_db
from lens.models import AuthSession, Profile
from lens.routes import proxy as proxy_routes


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
def auth_client(client, db_session):
    user = Profile(id=uuid.uuid4(), display_name="u@example.com")
    db_session.add(user)
    db_session.commit()
    client.cookies.set(SESSION_COOKIE, create_session(db_session, user.id))
    return client


def _fake_agents(monkeypatch, response: httpx.Response | Exception, captured: dict | None = None):
    def fake_get(url, headers=None, timeout=None):
        if captured is not None:
            captured["url"] = url
            captured["headers"] = headers or {}
        if isinstance(response, Exception):
            raise response
        return response

    monkeypatch.setattr(proxy_routes.httpx, "get", fake_get)


def test_proxy_requires_auth(client):
    assert client.get("/api/pools/abc").status_code == 401
    assert client.get("/api/health").status_code == 401


def test_pool_detail_is_proxied(auth_client, monkeypatch):
    captured: dict = {}
    payload = {"snapshot": {"pool_address": "abc"}, "ohlcv": None}
    _fake_agents(monkeypatch, httpx.Response(200, json=payload), captured)

    res = auth_client.get("/api/pools/abc?tf=1h")

    assert res.status_code == 200
    assert res.json() == payload
    assert captured["url"].endswith("/api/pools/abc?tf=1h")
    assert captured["headers"]["X-Service-Token"]


def test_pool_detail_rejects_bad_timeframe(auth_client, monkeypatch):
    _fake_agents(monkeypatch, httpx.Response(200, json={}))

    res = auth_client.get("/api/pools/abc?tf=7h")

    assert res.status_code == 400
    assert res.json()["detail"] == "invalid_timeframe"


def test_pool_detail_maps_agents_errors(auth_client, monkeypatch):
    _fake_agents(monkeypatch, httpx.Response(404, json={"error": "pool_not_found"}))
    assert auth_client.get("/api/pools/missing").status_code == 404

    _fake_agents(monkeypatch, httpx.ConnectError("boom"))
    assert auth_client.get("/api/pools/abc").status_code == 502


def test_health_is_proxied(auth_client, monkeypatch):
    payload = {"status": "ok", "universe_size": 3, "budget": {}}
    _fake_agents(monkeypatch, httpx.Response(200, json=payload))

    res = auth_client.get("/api/health")

    assert res.status_code == 200
    assert res.json() == payload
