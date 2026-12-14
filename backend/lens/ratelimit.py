"""In-memory token-bucket rate limiting for the single-instance deployment."""

from __future__ import annotations

import threading
import time
from dataclasses import dataclass

from fastapi import Depends, HTTPException, Request

from .auth.session import require_user
from .models import Profile
from .settings import get_settings


@dataclass
class _Bucket:
    tokens: float
    updated: float


class RateLimiter:
    def __init__(self, rate_per_min: int, burst: int | None = None) -> None:
        self.rate = max(rate_per_min, 1) / 60.0
        self.burst = float(burst if burst is not None else max(rate_per_min, 1))
        self._buckets: dict[str, _Bucket] = {}
        self._lock = threading.Lock()

    def allow(self, key: str) -> bool:
        now = time.monotonic()
        with self._lock:
            bucket = self._buckets.get(key)
            if bucket is None:
                bucket = _Bucket(self.burst, now)
                self._buckets[key] = bucket
            else:
                bucket.tokens = min(self.burst, bucket.tokens + (now - bucket.updated) * self.rate)
                bucket.updated = now
            if len(self._buckets) > 10_000:
                self._prune(now)
            if bucket.tokens < 1:
                return False
            bucket.tokens -= 1
            return True

    def _prune(self, now: float) -> None:
        stale = now - 3600
        for key in [k for k, b in self._buckets.items() if b.updated < stale]:
            del self._buckets[key]


_auth_limiter: RateLimiter | None = None
_chat_limiter: RateLimiter | None = None


def auth_limiter() -> RateLimiter:
    global _auth_limiter
    if _auth_limiter is None:
        _auth_limiter = RateLimiter(get_settings().rate_limit_auth_per_min)
    return _auth_limiter


def chat_limiter() -> RateLimiter:
    global _chat_limiter
    if _chat_limiter is None:
        _chat_limiter = RateLimiter(get_settings().rate_limit_chat_per_min)
    return _chat_limiter


def reset_limiters() -> None:
    global _auth_limiter, _chat_limiter
    _auth_limiter = None
    _chat_limiter = None


def limit_auth(request: Request) -> None:
    ip = request.client.host if request.client else "unknown"
    if not auth_limiter().allow(ip):
        raise HTTPException(status_code=429, detail="too_many_requests")


def limit_chat(user: Profile = Depends(require_user)) -> Profile:
    if not chat_limiter().allow(str(user.id)):
        raise HTTPException(status_code=429, detail="too_many_requests")
    return user
