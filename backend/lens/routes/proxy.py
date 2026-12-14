"""Session-authenticated proxies to the internal agents service.

The browser must never talk to agents directly: agents requires the service
token and is not exposed publicly.
"""

from __future__ import annotations

import httpx
from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import JSONResponse

from ..auth.session import require_user
from ..models import Profile
from ..settings import get_settings

router = APIRouter(tags=["proxy"])

POOL_TIMEFRAMES = {"1m", "5m", "15m", "1h", "4h", "1d"}


def _agents_get(path: str) -> JSONResponse:
    settings = get_settings()
    try:
        res = httpx.get(
            f"{settings.agents_url}{path}",
            headers={"X-Service-Token": settings.service_token},
            timeout=30.0,
        )
    except httpx.HTTPError:
        raise HTTPException(status_code=502, detail="agents_unavailable") from None

    if res.status_code == 404:
        raise HTTPException(status_code=404, detail="pool_not_found")
    if res.status_code == 429:
        raise HTTPException(status_code=429, detail="budget_exhausted")
    if res.status_code == 503:
        raise HTTPException(status_code=503, detail="data_unavailable")
    if res.status_code >= 400:
        raise HTTPException(status_code=502, detail="agents_error")
    return JSONResponse(res.json())


@router.get("/pools/{address}")
def pool_detail(
    address: str,
    tf: str | None = Query(default=None),
    _user: Profile = Depends(require_user),
) -> JSONResponse:
    if tf is not None and tf not in POOL_TIMEFRAMES:
        raise HTTPException(status_code=400, detail="invalid_timeframe")
    suffix = f"?tf={tf}" if tf else ""
    return _agents_get(f"/api/pools/{address}{suffix}")


@router.get("/health")
def health(_user: Profile = Depends(require_user)) -> JSONResponse:
    return _agents_get("/api/health")
