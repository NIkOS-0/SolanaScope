"""Build the sol-core data provider from orchestrator settings."""

from __future__ import annotations

from sol_core.data.coingecko import provider_from_env
from sol_core.data.fixtures import FixtureProvider
from sol_core.data.provider import DataProvider

from .settings import Settings


def build_provider(settings: Settings) -> DataProvider:
    if settings.data_provider == "coingecko":
        return provider_from_env()
    return FixtureProvider(settings.fixtures_dir)
