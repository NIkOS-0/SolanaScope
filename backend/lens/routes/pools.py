"""Session-authenticated OHLCV history with pagination for the pool inspector."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query
from sol_core.api.deps import CoreDeps
from sol_core.errors import BudgetExhausted, UniverseNotReady

from ..auth.session import require_user
from ..deps import get_core_deps
from ..models import Profile
from ..ratelimit import limit_chat

router = APIRouter(tags=["pools"])

TIMEFRAMES = {"1m", "5m", "15m", "1h", "4h", "1d"}
MAX_LIMIT = 1000


@router.get("/pools/{address}/ohlcv", dependencies=[Depends(limit_chat)])
def pool_ohlcv(
    address: str,
    tf: str = Query(default="1h"),
    before_ts: int | None = Query(default=None, gt=0),
    limit: int = Query(default=300),
    _user: Profile = Depends(require_user),
    deps: CoreDeps = Depends(get_core_deps),
) -> dict:
    if tf not in TIMEFRAMES:
        raise HTTPException(status_code=400, detail="invalid_timeframe")
    clamped = max(1, min(limit, MAX_LIMIT))

    try:
        ohlcv = deps.provider.get_ohlcv(address, tf, limit=clamped, before_ts=before_ts)  # type: ignore[arg-type]
    except BudgetExhausted:
        raise HTTPException(status_code=429, detail="budget_exhausted") from None
    except UniverseNotReady:
        raise HTTPException(status_code=503, detail="data_unavailable") from None

    if ohlcv is None:
        raise HTTPException(status_code=404, detail="ohlcv_not_found")

    return {
        "timeframe": ohlcv.timeframe,
        "ts": ohlcv.ts.tolist(),
        "open": ohlcv.open.tolist(),
        "high": ohlcv.high.tolist(),
        "low": ohlcv.low.tolist(),
        "close": ohlcv.close.tolist(),
        "volume": ohlcv.volume.tolist(),
    }
