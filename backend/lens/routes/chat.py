"""Authenticated chat proxy: streams the agents' SSE response and persists history."""

from __future__ import annotations

import json
import uuid
from collections.abc import Iterator
from datetime import UTC, datetime

import httpx
from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..auth.session import require_user
from ..db import get_db
from ..models import ChatSession, Message, Profile, QueryRun
from ..quota import QuotaExceeded, check_message_quota, record_message
from ..ratelimit import limit_chat
from ..settings import get_settings

router = APIRouter(prefix="/chat", tags=["chat"])


class ChatContextMatch(BaseModel):
    pool_address: str
    symbol: str = ""
    name: str = ""
    dex: str = ""


class ChatContext(BaseModel):
    selected: ChatContextMatch | None = None
    matches: list[ChatContextMatch] | None = None


class ChatIn(BaseModel):
    message: str
    context: ChatContext | None = None
    chat_session_id: uuid.UUID | None = None


def _parse_event(raw: str) -> tuple[str, dict | None]:
    event = "message"
    data = ""
    for line in raw.split("\n"):
        if line.startswith("event:"):
            event = line[6:].strip()
        elif line.startswith("data:"):
            data += line[5:].strip()
    if not data:
        return event, None
    try:
        return event, json.loads(data)
    except json.JSONDecodeError:
        return event, None


def _get_or_create_chat(db: Session, user: Profile, chat_id: uuid.UUID | None, title: str) -> ChatSession:
    if chat_id is not None:
        chat = db.get(ChatSession, chat_id)
        if chat is None or chat.user_id != user.id:
            raise HTTPException(status_code=404, detail="chat_not_found")
        return chat
    chat = ChatSession(user_id=user.id, title=title[:200])
    db.add(chat)
    db.commit()
    return chat


@router.post("", dependencies=[Depends(limit_chat)])
def chat(
    body: ChatIn,
    user: Profile = Depends(require_user),
    db: Session = Depends(get_db),
) -> StreamingResponse:
    message = body.message.strip()
    if not message:
        raise HTTPException(status_code=400, detail="message_required")

    try:
        check_message_quota(db, user.id)
    except QuotaExceeded:
        db.rollback()
        raise HTTPException(status_code=429, detail="quota_exceeded") from None

    chat_row = _get_or_create_chat(db, user, body.chat_session_id, message)
    db.add(Message(chat_session_id=chat_row.id, role="user", content=message))
    chat_row.updated_at = datetime.now(UTC)
    db.commit()

    settings = get_settings()
    payload = {
        "message": message,
        "context": body.context.model_dump(exclude_none=True) if body.context else None,
    }

    def stream() -> Iterator[bytes]:
        answer_parts: list[str] = []
        summary: dict | None = None
        client = httpx.Client(timeout=httpx.Timeout(30.0, read=180.0))
        try:
            with client.stream(
                "POST",
                f"{settings.agents_url}/api/chat",
                json=payload,
                headers={
                    "X-Service-Token": settings.service_token,
                    "X-User-Id": str(user.id),
                },
            ) as response:
                response.raise_for_status()
                buffer = ""
                for chunk in response.iter_text():
                    buffer += chunk.replace("\r\n", "\n")
                    boundary = buffer.find("\n\n")
                    while boundary != -1:
                        raw, buffer = buffer[:boundary], buffer[boundary + 2 :]
                        event, data = _parse_event(raw)
                        if event == "answer" and data:
                            answer_parts.append(str(data.get("text", "")))
                        elif event == "result" and data:
                            candidate = data.get("summary")
                            if isinstance(candidate, dict):
                                summary = candidate
                        yield f"{raw}\n\n".encode()
                        boundary = buffer.find("\n\n")
        except httpx.HTTPError as exc:
            detail = getattr(exc, "response", None)
            status = getattr(detail, "status_code", 502)
            error = {"error": "agents_unavailable", "message": "The assistant is unavailable right now."}
            if status == 429:
                error = {"error": "busy", "message": "Another request is in progress. Try again shortly."}
            yield f"event: error\ndata: {json.dumps(error)}\n\n".encode()
        finally:
            client.close()
            answer = "".join(answer_parts).strip()
            if answer:
                db.add(Message(chat_session_id=chat_row.id, role="assistant", content=answer))
            if summary is not None:
                db.add(
                    QueryRun(
                        chat_session_id=chat_row.id,
                        query_json=summary.get("query") if isinstance(summary.get("query"), dict) else None,
                        summary_json=summary,
                        calls_used=int(summary.get("calls_used") or 0),
                    )
                )
            record_message(db, user.id, searched=summary is not None)

    headers = {"Cache-Control": "no-cache", "X-Accel-Buffering": "no", "X-Chat-Session-Id": str(chat_row.id)}
    return StreamingResponse(stream(), media_type="text/event-stream", headers=headers)


@router.get("/sessions")
def list_sessions(user: Profile = Depends(require_user), db: Session = Depends(get_db)) -> list[dict]:
    rows = db.scalars(
        select(ChatSession).where(ChatSession.user_id == user.id).order_by(ChatSession.updated_at.desc()).limit(50)
    ).all()
    return [
        {"id": str(r.id), "title": r.title, "created_at": r.created_at.isoformat(), "updated_at": r.updated_at.isoformat()}
        for r in rows
    ]


@router.get("/sessions/{chat_id}")
def get_session(
    chat_id: uuid.UUID,
    user: Profile = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    chat_row = db.get(ChatSession, chat_id)
    if chat_row is None or chat_row.user_id != user.id:
        raise HTTPException(status_code=404, detail="chat_not_found")
    latest_run = db.scalar(
        select(QueryRun)
        .where(QueryRun.chat_session_id == chat_id)
        .order_by(QueryRun.created_at.desc())
        .limit(1)
    )
    return {
        "id": str(chat_row.id),
        "title": chat_row.title,
        "created_at": chat_row.created_at.isoformat(),
        "updated_at": chat_row.updated_at.isoformat(),
        "latest_summary": latest_run.summary_json if latest_run is not None else None,
    }


@router.get("/sessions/{chat_id}/messages")
def list_messages(
    chat_id: uuid.UUID,
    user: Profile = Depends(require_user),
    db: Session = Depends(get_db),
) -> list[dict]:
    chat_row = db.get(ChatSession, chat_id)
    if chat_row is None or chat_row.user_id != user.id:
        raise HTTPException(status_code=404, detail="chat_not_found")
    rows = db.scalars(
        select(Message).where(Message.chat_session_id == chat_id).order_by(Message.created_at)
    ).all()
    return [{"id": str(m.id), "role": m.role, "content": m.content, "created_at": m.created_at.isoformat()} for m in rows]


@router.delete("/sessions/{chat_id}")
def delete_session(
    chat_id: uuid.UUID,
    user: Profile = Depends(require_user),
    db: Session = Depends(get_db),
) -> dict:
    chat_row = db.get(ChatSession, chat_id)
    if chat_row is None or chat_row.user_id != user.id:
        raise HTTPException(status_code=404, detail="chat_not_found")
    db.delete(chat_row)
    db.commit()
    return {"status": "deleted"}
