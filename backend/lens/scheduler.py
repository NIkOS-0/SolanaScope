"""Periodic universe refresh for the live CoinGecko provider."""

from __future__ import annotations

import logging

from apscheduler.schedulers.background import BackgroundScheduler

from .settings import Settings

log = logging.getLogger("lens.scheduler")


def start_scheduler(provider, settings: Settings) -> BackgroundScheduler | None:
    refresh = getattr(provider, "refresh_universe", None)
    if settings.data_provider != "coingecko" or refresh is None:
        return None
    scheduler = BackgroundScheduler(timezone="UTC")
    scheduler.add_job(
        refresh,
        "interval",
        seconds=settings.universe_refresh_sec,
        id="refresh_universe",
        max_instances=1,
        coalesce=True,
        replace_existing=True,
    )
    scheduler.start()
    log.info("universe refresh scheduled every %ss", settings.universe_refresh_sec)
    return scheduler


def stop_scheduler(scheduler: BackgroundScheduler | None) -> None:
    if scheduler is not None:
        scheduler.shutdown(wait=False)
