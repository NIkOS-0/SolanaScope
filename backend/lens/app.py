"""SolanaScope orchestrator app: mounts the sol-core router under /api/v1."""

from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sol_core.api.router import build_core_router

from .auth import require_service_token
from .deps import get_core_deps
from .middleware import OriginCheckMiddleware, RequestContextMiddleware, SecurityHeadersMiddleware
from .routes.auth import router as auth_router
from .routes.chat import router as chat_router
from .routes.pools import router as pools_router
from .routes.product import router as product_router
from .routes.proxy import router as proxy_router
from .routes.usage import router as usage_router
from .scheduler import start_scheduler, stop_scheduler
from .settings import get_settings

log = logging.getLogger("lens.app")

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")

settings = get_settings()
deps = get_core_deps()
provider = deps.provider


@asynccontextmanager
async def lifespan(app: FastAPI):
    refresh = getattr(provider, "refresh_universe", None)
    if refresh is not None:
        try:
            universe = refresh()
            log.info("universe ready: %s pools", len(universe.pools))
        except Exception as exc:  # noqa: BLE001
            log.warning("initial universe refresh failed: %s", exc)
    scheduler = start_scheduler(provider, settings)
    try:
        yield
    finally:
        stop_scheduler(scheduler)


app = FastAPI(title="SolanaScope Orchestrator", version="0.1.0", lifespan=lifespan)
# Last added = outermost. Context middleware wraps everything so every response gets a request id.
app.add_middleware(OriginCheckMiddleware)
app.add_middleware(SecurityHeadersMiddleware)
app.add_middleware(RequestContextMiddleware)
if not settings.is_prod and settings.cors_origins:
    # Production is served from a single origin behind the reverse proxy, so CORS is dev-only.
    app.add_middleware(
        CORSMiddleware,
        allow_origins=list(settings.cors_origins),
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
        expose_headers=["X-Chat-Session-Id", "X-Request-Id"],
    )
app.include_router(auth_router, prefix="/api")
app.include_router(chat_router, prefix="/api")
app.include_router(usage_router, prefix="/api")
app.include_router(pools_router, prefix="/api")
app.include_router(proxy_router, prefix="/api")
app.include_router(
    build_core_router(deps),
    prefix="/api/v1",
    dependencies=[Depends(require_service_token)],
)
app.include_router(product_router, prefix="/api/v1")
