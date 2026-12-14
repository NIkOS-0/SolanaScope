"""Session issuance, lookup and revocation for the SolanaScope backend."""

from __future__ import annotations

import hashlib
import secrets
from datetime import UTC, datetime, timedelta

from fastapi import Depends, HTTPException, Request
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from ..db import get_db
from ..models import AuthSession, Profile
from ..settings import get_settings

SESSION_COOKIE = "ss_session"


def session_cookie_name() -> str:
    """Use the __Host- prefix in production (requires Secure, Path=/ and no Domain)."""
    return f"__Host-{SESSION_COOKIE}" if get_settings().is_prod else SESSION_COOKIE


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def create_session(
    db: Session,
    user_id,
    *,
    user_agent: str | None = None,
    ip: str | None = None,
) -> str:
    token = secrets.token_urlsafe(32)
    ttl = get_settings().session_ttl_seconds
    # Opportunistic retention: drop this user's expired sessions.
    db.execute(
        delete(AuthSession).where(
            AuthSession.user_id == user_id, AuthSession.expires_at < datetime.now(UTC)
        )
    )
    db.add(
        AuthSession(
            user_id=user_id,
            token_hash=hash_token(token),
            expires_at=datetime.now(UTC) + timedelta(seconds=ttl),
            user_agent=(user_agent or "")[:300] or None,
            ip=(ip or "")[:64] or None,
        )
    )
    db.commit()
    return token


def revoke_session(db: Session, token: str) -> None:
    row = db.scalar(select(AuthSession).where(AuthSession.token_hash == hash_token(token)))
    if row is not None and row.revoked_at is None:
        row.revoked_at = datetime.now(UTC)
        db.commit()


def resolve_session(db: Session, token: str) -> Profile | None:
    row = db.scalar(select(AuthSession).where(AuthSession.token_hash == hash_token(token)))
    if row is None or row.revoked_at is not None:
        return None
    expires_at = row.expires_at
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=UTC)
    if expires_at <= datetime.now(UTC):
        return None
    return db.get(Profile, row.user_id)


def request_token(request: Request) -> str | None:
    return request.cookies.get(session_cookie_name()) or request.cookies.get(SESSION_COOKIE)


def require_user(request: Request, db: Session = Depends(get_db)) -> Profile:
    token = request_token(request)
    if not token:
        raise HTTPException(status_code=401, detail="unauthenticated")
    user = resolve_session(db, token)
    if user is None:
        raise HTTPException(status_code=401, detail="unauthenticated")
    return user
