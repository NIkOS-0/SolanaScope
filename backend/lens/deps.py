"""Shared sol-core dependencies for the orchestrator process."""

from __future__ import annotations

from functools import lru_cache

from sol_core.api.deps import CoreDeps, build_core_deps

from .provider import build_provider
from .settings import get_settings


@lru_cache
def get_core_deps() -> CoreDeps:
    return build_core_deps(build_provider(get_settings()), llm=None)
