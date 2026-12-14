import uuid
from datetime import UTC, datetime
from types import SimpleNamespace

import numpy as np
import pytest
from fastapi.testclient import TestClient
from sol_core.data.types import Ohlcv
from sol_core.errors import BudgetExhausted
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from lens.app import app
from lens.auth.session import SESSION_COOKIE, create_session
from lens.db import Base, get_db
from lens.deps import get_core_deps
from lens.models import AuthSession, Profile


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


class FakeProvider:
    def __init__(self, result: Ohlcv | None = None, error: Exception | None = None) -> None:
        self.calls: list[dict] = []
        self.result = result
        self.error = error

    def get_ohlcv(self, pool_address, timeframe, limit=300, before_ts=None, priority="interactive"):
        self.calls.append(
            {"pool_address": pool_address, "timeframe": timeframe, "limit": limit, "before_ts": before_ts}
        )
        if self.error is not None:
            raise self.error
        return self.result


def _override_provider(fake: FakeProvider):
    app.dependency_overrides[get_core_deps] = lambda: SimpleNamespace(provider=fake)


def _ohlcv(n: int = 3, start: int = 1_700_000_000) -> Ohlcv:
    ts = np.arange(start, start + n * 3600, 3600, dtype=np.int64)
    base = np.arange(1.0, n + 1.0)
    return Ohlcv(
        pool_address="pool-1",
        timeframe="1h",
        ts=ts,
        open=base,
        high=base + 0.5,
        low=base - 0.5,
        close=base + 0.25,
        volume=base * 10,
        as_of=datetime.now(UTC),
    )


def test_ohlcv_requires_auth(client):
    assert client.get("/api/pools/pool-1/ohlcv").status_code == 401


def test_ohlcv_paginates(auth_client):
    fake = FakeProvider(result=_ohlcv())
    _override_provider(fake)

    res = auth_client.get("/api/pools/pool-1/ohlcv?tf=1h&before_ts=1699999999&limit=450")

    assert res.status_code == 200
    body = res.json()
    assert body["timeframe"] == "1h"
    assert len(body["ts"]) == 3
    assert len(body["close"]) == 3
    assert fake.calls == [
        {"pool_address": "pool-1", "timeframe": "1h", "limit": 450, "before_ts": 1699999999}
    ]


def test_ohlcv_clamps_limit(auth_client):
    fake = FakeProvider(result=_ohlcv())
    _override_provider(fake)

    assert auth_client.get("/api/pools/pool-1/ohlcv?limit=5000").status_code == 200
    assert fake.calls[0]["limit"] == 1000


def test_ohlcv_rejects_bad_timeframe(auth_client):
    fake = FakeProvider(result=_ohlcv())
    _override_provider(fake)

    res = auth_client.get("/api/pools/pool-1/ohlcv?tf=7h")

    assert res.status_code == 400
    assert res.json()["detail"] == "invalid_timeframe"
    assert fake.calls == []


def test_ohlcv_not_found(auth_client):
    _override_provider(FakeProvider(result=None))

    res = auth_client.get("/api/pools/pool-1/ohlcv")

    assert res.status_code == 404
    assert res.json()["detail"] == "ohlcv_not_found"


def test_ohlcv_budget_exhausted(auth_client):
    _override_provider(FakeProvider(error=BudgetExhausted("budget")))

    res = auth_client.get("/api/pools/pool-1/ohlcv")

    assert res.status_code == 429
    assert res.json()["detail"] == "budget_exhausted"
