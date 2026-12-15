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
from lens.models import AuthSession, ChatSession, Message, Profile, QueryRun, UsageDaily
from lens.routes import chat as chat_routes

TABLES = [Profile.__table__, AuthSession.__table__, ChatSession.__table__, Message.__table__, QueryRun.__table__, UsageDaily.__table__]


@pytest.fixture
def db_session():
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(engine, tables=TABLES)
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
def user(db_session) -> Profile:
    profile = Profile(id=uuid.uuid4(), display_name="u@example.com")
    db_session.add(profile)
    db_session.commit()
    return profile


@pytest.fixture
def auth_client(client, db_session, user):
    token = create_session(db_session, user.id)
    client.cookies.set(SESSION_COOKIE, token)
    return client


SSE_BODY = (
    'event: status\ndata: {"phase":"start","message":"understanding"}\n\n'
    'event: answer\ndata: {"text":"Found 1 token."}\n\n'
    'event: result\ndata: {"summary":{"count":1,"calls_used":3,"matches":[],"query":{"version":"1.0"}}}\n\n'
    'event: done\ndata: {}\n\n'
)


def _fake_agents(monkeypatch, body: str = SSE_BODY):
    transport = httpx.MockTransport(lambda request: httpx.Response(200, text=body))
    real_client = httpx.Client

    def factory(*args, **kwargs):
        kwargs["transport"] = transport
        return real_client(*args, **kwargs)

    monkeypatch.setattr(chat_routes.httpx, "Client", factory)


def test_chat_requires_auth(client):
    res = client.post("/api/chat", json={"message": "hi"})
    assert res.status_code == 401


def test_chat_streams_and_persists(auth_client, db_session, user, monkeypatch):
    _fake_agents(monkeypatch)

    res = auth_client.post("/api/chat", json={"message": "find quiet tokens"})

    assert res.status_code == 200
    assert "event: answer" in res.text
    chat_id = uuid.UUID(res.headers["X-Chat-Session-Id"])

    messages = db_session.query(Message).filter_by(chat_session_id=chat_id).all()
    roles = sorted(m.role for m in messages)
    assert roles == ["assistant", "user"]
    assert db_session.query(QueryRun).filter_by(chat_session_id=chat_id).count() == 1
    usage = db_session.query(UsageDaily).filter_by(user_id=user.id).one()
    assert usage.messages == 1 and usage.searches == 1


def test_chat_history_endpoints(auth_client, db_session, user):
    chat = ChatSession(user_id=user.id, title="hello")
    db_session.add(chat)
    db_session.commit()
    db_session.add(Message(chat_session_id=chat.id, role="user", content="hello"))
    db_session.commit()

    sessions = auth_client.get("/api/chat/sessions").json()
    assert sessions[0]["id"] == str(chat.id)

    messages = auth_client.get(f"/api/chat/sessions/{chat.id}/messages").json()
    assert messages[0]["content"] == "hello"

    assert auth_client.delete(f"/api/chat/sessions/{chat.id}").status_code == 200
    assert db_session.get(ChatSession, chat.id) is None


def test_history_is_scoped_to_owner(auth_client, db_session):
    other = Profile(id=uuid.uuid4(), display_name="other@example.com")
    db_session.add(other)
    db_session.commit()
    chat = ChatSession(user_id=other.id, title="secret")
    db_session.add(chat)
    db_session.commit()

    assert auth_client.get(f"/api/chat/sessions/{chat.id}/messages").status_code == 404
    assert auth_client.delete(f"/api/chat/sessions/{chat.id}").status_code == 404


def test_quota_exceeded(auth_client, db_session, user, monkeypatch):
    from datetime import UTC, datetime

    from lens.quota import QuotaExceeded
    from lens.routes import chat as chat_routes_module

    day = datetime.now(UTC).replace(hour=0, minute=0, second=0, microsecond=0)
    db_session.add(UsageDaily(user_id=user.id, date=day, messages=999, searches=0))
    db_session.commit()

    def raise_quota(db, user_id):
        raise QuotaExceeded("messages")

    monkeypatch.setattr(chat_routes_module, "check_message_quota", raise_quota)

    res = auth_client.post("/api/chat", json={"message": "again"})
    assert res.status_code == 429
    assert res.json()["detail"] == "quota_exceeded"


def test_usage_endpoint(auth_client, user):
    res = auth_client.get("/api/usage")
    assert res.status_code == 200
    body = res.json()
    assert body["messages"] == 0
    assert body["limits"]["messages"] > 0


def test_get_session_returns_latest_summary(auth_client, db_session, user):
    from datetime import UTC, datetime, timedelta

    chat = ChatSession(user_id=user.id, title="hello")
    db_session.add(chat)
    db_session.commit()
    now = datetime.now(UTC)
    db_session.add(
        QueryRun(chat_session_id=chat.id, summary_json={"count": 1}, calls_used=2, created_at=now - timedelta(minutes=1))
    )
    db_session.add(QueryRun(chat_session_id=chat.id, summary_json={"count": 5}, calls_used=3, created_at=now))
    db_session.commit()

    res = auth_client.get(f"/api/chat/sessions/{chat.id}")

    assert res.status_code == 200
    body = res.json()
    assert body["id"] == str(chat.id)
    assert body["latest_summary"] == {"count": 5}


def test_get_session_without_runs_has_null_summary(auth_client, db_session, user):
    chat = ChatSession(user_id=user.id, title="empty")
    db_session.add(chat)
    db_session.commit()

    res = auth_client.get(f"/api/chat/sessions/{chat.id}")

    assert res.status_code == 200
    assert res.json()["latest_summary"] is None


def test_get_session_is_scoped_to_owner(auth_client, db_session):
    other = Profile(id=uuid.uuid4(), display_name="other@example.com")
    db_session.add(other)
    db_session.commit()
    chat = ChatSession(user_id=other.id, title="secret")
    db_session.add(chat)
    db_session.commit()

    assert auth_client.get(f"/api/chat/sessions/{chat.id}").status_code == 404
