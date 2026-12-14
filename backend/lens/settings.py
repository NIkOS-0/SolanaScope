"""Runtime configuration for the SolanaScope orchestrator."""

from __future__ import annotations

import os
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

from sol_core.config import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parent.parent

load_dotenv(BACKEND_DIR / ".env")

DEV_SERVICE_TOKEN = "dev-service-token"


def _resolve_dir(value: str, default: str) -> Path:
    path = Path(value or default)
    if not path.is_absolute():
        path = (BACKEND_DIR / path).resolve()
    return path


@dataclass(frozen=True)
class Settings:
    env: str
    data_provider: str
    fixtures_dir: Path
    database_url: str
    supabase_url: str
    supabase_anon_key: str
    supabase_service_role_key: str
    session_secret: str
    session_ttl_seconds: int
    service_token: str
    cors_origins: tuple[str, ...]
    universe_refresh_sec: int
    agents_url: str
    user_daily_messages: int
    user_daily_searches: int
    rate_limit_auth_per_min: int
    rate_limit_chat_per_min: int

    @property
    def is_prod(self) -> bool:
        return self.env == "prod"


def _require_prod(name: str, value: str) -> str:
    if not value or value.startswith("change-me"):
        raise RuntimeError(f"{name} must be set in production")
    return value


@lru_cache
def get_settings() -> Settings:
    env = (os.environ.get("ENV") or "dev").strip().lower()
    data_provider = (os.environ.get("DATA_PROVIDER") or "fixture").strip().lower()
    if data_provider not in {"fixture", "coingecko"}:
        data_provider = "fixture"
    origins = tuple(
        origin.strip()
        for origin in (os.environ.get("CORS_ORIGINS") or "http://localhost:5173").split(",")
        if origin.strip()
    )
    service_token = (os.environ.get("SERVICE_TOKEN") or DEV_SERVICE_TOKEN).strip()
    session_secret = (os.environ.get("SESSION_SECRET") or "").strip()
    if env == "prod":
        if service_token == DEV_SERVICE_TOKEN:
            raise RuntimeError("SERVICE_TOKEN must be set in production")
        session_secret = _require_prod("SESSION_SECRET", session_secret)
    return Settings(
        env=env,
        data_provider=data_provider,
        fixtures_dir=_resolve_dir(os.environ.get("FIXTURES_DIR", ""), "../../sol-core/fixtures"),
        database_url=(os.environ.get("DATABASE_URL") or "").strip(),
        supabase_url=(os.environ.get("SUPABASE_URL") or "").strip().rstrip("/"),
        supabase_anon_key=(os.environ.get("SUPABASE_ANON_KEY") or "").strip(),
        supabase_service_role_key=(os.environ.get("SUPABASE_SERVICE_ROLE_KEY") or "").strip(),
        session_secret=session_secret,
        session_ttl_seconds=int(os.environ.get("SESSION_TTL_SECONDS") or str(7 * 24 * 3600)),
        service_token=service_token,
        cors_origins=origins,
        universe_refresh_sec=int(os.environ.get("UNIVERSE_REFRESH_SEC") or "600"),
        agents_url=(os.environ.get("AGENTS_URL") or "http://localhost:8787").strip().rstrip("/"),
        user_daily_messages=int(os.environ.get("USER_DAILY_MESSAGES") or "200"),
        user_daily_searches=int(os.environ.get("USER_DAILY_SEARCHES") or "50"),
        rate_limit_auth_per_min=int(os.environ.get("RATE_LIMIT_AUTH_PER_MIN") or "10"),
        rate_limit_chat_per_min=int(os.environ.get("RATE_LIMIT_CHAT_PER_MIN") or "10"),
    )
