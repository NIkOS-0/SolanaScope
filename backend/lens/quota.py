"""Per-user daily quota accounting for the free tier."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime

from sqlalchemy import select
from sqlalchemy.orm import Session

from .models import UsageDaily
from .settings import get_settings


class QuotaExceeded(Exception):
    def __init__(self, kind: str) -> None:
        super().__init__(kind)
        self.kind = kind


def _today() -> datetime:
    now = datetime.now(UTC)
    return now.replace(hour=0, minute=0, second=0, microsecond=0)


def _row(db: Session, user_id: uuid.UUID) -> UsageDaily:
    day = _today()
    row = db.scalar(select(UsageDaily).where(UsageDaily.user_id == user_id, UsageDaily.date == day))
    if row is None:
        row = UsageDaily(user_id=user_id, date=day, searches=0, messages=0)
        db.add(row)
        db.flush()
    return row


def check_message_quota(db: Session, user_id: uuid.UUID) -> UsageDaily:
    """Raise QuotaExceeded if the user already reached the daily message limit."""
    row = _row(db, user_id)
    if row.messages >= get_settings().user_daily_messages:
        raise QuotaExceeded("messages")
    return row


def record_message(db: Session, user_id: uuid.UUID, *, searched: bool = False) -> UsageDaily:
    row = _row(db, user_id)
    row.messages += 1
    if searched:
        row.searches += 1
    db.commit()
    return row

def usage_snapshot(db: Session, user_id: uuid.UUID) -> dict:
    row = _row(db, user_id)
    db.commit()
    settings = get_settings()
    return {
        "date": row.date.date().isoformat(),
        "messages": row.messages,
        "searches": row.searches,
        "limits": {
            "messages": settings.user_daily_messages,
            "searches": settings.user_daily_searches,
        },
    }
