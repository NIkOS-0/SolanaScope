"""Email/password authentication routes backed by Supabase Auth."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy.orm import Session

from ..auth.session import (
    create_session,
    request_token,
    require_user,
    revoke_session,
    session_cookie_name,
)
from ..auth.supabase import AuthError, SupabaseAuth, build_auth
from ..db import get_db
from ..models import Profile
from ..ratelimit import limit_auth
from ..settings import get_settings

router = APIRouter(prefix="/auth", tags=["auth"])


class RegisterIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)


class LoginIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class RecoverIn(BaseModel):
    email: EmailStr


class ResetIn(BaseModel):
    access_token: str = Field(min_length=8)
    password: str = Field(min_length=8, max_length=128)


class UserOut(BaseModel):
    id: str
    display_name: str | None = None


def get_auth() -> SupabaseAuth:
    auth = build_auth()
    if auth is None:
        raise HTTPException(status_code=503, detail="auth_not_configured")
    return auth


def _client_meta(request: Request) -> tuple[str | None, str | None]:
    return request.headers.get("user-agent"), request.client.host if request.client else None


def _set_cookie(response: Response, token: str) -> None:
    settings = get_settings()
    response.set_cookie(
        session_cookie_name(),
        token,
        max_age=settings.session_ttl_seconds,
        httponly=True,
        secure=settings.is_prod,
        samesite="lax",
        path="/",
    )


def _upsert_profile(db: Session, user_id: uuid.UUID, email: str | None) -> Profile:
    profile = db.get(Profile, user_id)
    if profile is None:
        profile = Profile(id=user_id, display_name=email, last_seen_at=datetime.now(UTC))
        db.add(profile)
    else:
        profile.last_seen_at = datetime.now(UTC)
    db.commit()
    return profile


def _translate_auth_error(exc: AuthError) -> HTTPException:
    if exc.status in (400, 422) and "already" in exc.message.lower():
        return HTTPException(status_code=409, detail="email_already_registered")
    if exc.status in (400, 401, 422):
        return HTTPException(status_code=401, detail="invalid_credentials")
    if exc.status == 429:
        return HTTPException(status_code=429, detail="too_many_attempts")
    return HTTPException(status_code=503 if exc.status >= 500 else exc.status, detail=exc.message)


@router.post("/register", response_model=dict, dependencies=[Depends(limit_auth)])
def register(body: RegisterIn, auth: SupabaseAuth = Depends(get_auth)) -> dict:
    try:
        result = auth.sign_up(body.email, body.password)
    except AuthError as exc:
        raise _translate_auth_error(exc) from None
    user = result.get("user") or result
    # Supabase obfuscates existing confirmed users as a 200 with no identities:
    # no email is sent in that case, so report the conflict instead of "sent".
    if isinstance(user, dict) and user.get("identities") == []:
        raise HTTPException(status_code=409, detail="email_already_registered")
    # With email confirmation enabled Supabase returns a user but no session.
    return {"status": "confirmation_sent", "user_id": user.get("id")}


@router.post("/login", response_model=UserOut, dependencies=[Depends(limit_auth)])
def login(
    body: LoginIn,
    request: Request,
    response: Response,
    auth: SupabaseAuth = Depends(get_auth),
    db: Session = Depends(get_db),
) -> UserOut:
    try:
        result = auth.sign_in(body.email, body.password)
    except AuthError as exc:
        raise _translate_auth_error(exc) from None
    access_token = result.get("access_token")
    if not access_token:
        raise HTTPException(status_code=401, detail="invalid_credentials")
    try:
        user = auth.get_user(access_token)
    except AuthError as exc:
        raise _translate_auth_error(exc) from None
    user_id = uuid.UUID(user["id"])
    profile = _upsert_profile(db, user_id, user.get("email") or body.email)
    user_agent, ip = _client_meta(request)
    token = create_session(db, profile.id, user_agent=user_agent, ip=ip)
    _set_cookie(response, token)
    return UserOut(id=str(profile.id), display_name=profile.display_name)


@router.post("/recover", response_model=dict, dependencies=[Depends(limit_auth)])
def recover(body: RecoverIn, auth: SupabaseAuth = Depends(get_auth)) -> dict:
    try:
        auth.recover(body.email)
    except AuthError as exc:
        raise _translate_auth_error(exc) from None
    # Always report success so the endpoint does not reveal which emails exist.
    return {"status": "recovery_sent"}


@router.post("/reset", response_model=dict, dependencies=[Depends(limit_auth)])
def reset(body: ResetIn, auth: SupabaseAuth = Depends(get_auth)) -> dict:
    try:
        auth.update_password(body.access_token, body.password)
    except AuthError as exc:
        raise _translate_auth_error(exc) from None
    return {"status": "password_updated"}


@router.get("/me", response_model=UserOut)
def me(user: Profile = Depends(require_user)) -> UserOut:
    return UserOut(id=str(user.id), display_name=user.display_name)


@router.post("/logout", response_model=dict)
def logout(
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
) -> dict:
    token = request_token(request)
    if token:
        revoke_session(db, token)
    response.delete_cookie(session_cookie_name(), path="/")
    response.delete_cookie("ss_session", path="/")
    return {"status": "logged_out"}
