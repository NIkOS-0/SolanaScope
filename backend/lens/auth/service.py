"""Service-to-service authentication for the orchestrator API."""

from __future__ import annotations

import hmac

from fastapi import Header, HTTPException

from ..settings import get_settings


def require_service_token(x_service_token: str | None = Header(default=None, alias="X-Service-Token")) -> None:
    expected = get_settings().service_token
    if not expected:
        # Never allow an unauthenticated internal API in production.
        if get_settings().is_prod:
            raise HTTPException(status_code=401, detail="unauthorized")
        return
    if not x_service_token or not hmac.compare_digest(x_service_token, expected):
        raise HTTPException(status_code=401, detail="unauthorized")
