"""Per-user usage and quota status."""

from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from ..auth.session import require_user
from ..db import get_db
from ..models import Profile
from ..quota import usage_snapshot

router = APIRouter(prefix="/usage", tags=["usage"])


@router.get("")
def usage(user: Profile = Depends(require_user), db: Session = Depends(get_db)) -> dict:
    return usage_snapshot(db, user.id)
