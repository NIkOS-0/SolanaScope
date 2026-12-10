"""Product-specific routes that live outside the frozen sol-core contract."""

from __future__ import annotations

from fastapi import APIRouter, Depends
from sol_core.dsl.models import Query

from ..auth import require_service_token

router = APIRouter()


@router.get("/query-schema", dependencies=[Depends(require_service_token)])
def query_schema() -> dict:
    """JSON Schema of the Query DSL, so the data agent can build valid queries."""
    return Query.model_json_schema()


@router.get("/healthz")
def healthz() -> dict:
    return {"status": "ok"}
