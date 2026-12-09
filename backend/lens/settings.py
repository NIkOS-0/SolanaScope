"""Runtime configuration for the SolanaScope orchestrator."""

from __future__ import annotations

import os
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

from sol_core.config import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parent.parent

load_dotenv(BACKEND_DIR / ".env")


def _resolve_dir(value: str, default: str) -> Path:
    path = Path(value or default)
    if not path.is_absolute():
        path = (BACKEND_DIR / path).resolve()
    return path


@dataclass(frozen=True)
class Settings:
    data_provider: str
    fixtures_dir: Path
    service_token: str
    cors_origins: tuple[str, ...]
    universe_refresh_sec: int


@lru_cache
def get_settings() -> Settings:
    data_provider = (os.environ.get("DATA_PROVIDER") or "fixture").strip().lower()
    if data_provider not in {"fixture", "coingecko"}:
        data_provider = "fixture"
    origins = tuple(
        origin.strip()
        for origin in (os.environ.get("CORS_ORIGINS") or "http://localhost:5173").split(",")
        if origin.strip()
    )
    return Settings(
        data_provider=data_provider,
        fixtures_dir=_resolve_dir(os.environ.get("FIXTURES_DIR", ""), "../../sol-core/fixtures"),
        service_token=(os.environ.get("SERVICE_TOKEN") or "dev-service-token").strip(),
        cors_origins=origins,
        universe_refresh_sec=int(os.environ.get("UNIVERSE_REFRESH_SEC") or "600"),
    )
