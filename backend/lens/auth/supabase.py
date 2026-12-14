"""Minimal Supabase Auth (GoTrue) client used server-side only."""

from __future__ import annotations

import httpx

from ..settings import get_settings


class AuthError(Exception):
    def __init__(self, status: int, message: str) -> None:
        super().__init__(message)
        self.status = status
        self.message = message


class SupabaseAuth:
    """Thin wrapper over the GoTrue REST endpoints we need."""

    def __init__(self, base_url: str, anon_key: str, client: httpx.Client | None = None) -> None:
        self._base = base_url.rstrip("/")
        self._anon = anon_key
        self._client = client or httpx.Client(timeout=15.0)

    def _headers(self, access_token: str | None = None) -> dict[str, str]:
        token = access_token or self._anon
        return {"apikey": self._anon, "Authorization": f"Bearer {token}", "Content-Type": "application/json"}

    def _request(self, method: str, path: str, *, json: dict | None = None, access_token: str | None = None) -> dict:
        if not self._base or not self._anon:
            raise AuthError(503, "auth_not_configured")
        try:
            res = self._client.request(
                method, f"{self._base}/auth/v1{path}", json=json, headers=self._headers(access_token)
            )
        except httpx.HTTPError as exc:
            raise AuthError(502, "auth_unreachable") from exc
        if res.status_code >= 400:
            message = "auth_error"
            try:
                body = res.json()
                message = body.get("msg") or body.get("error_description") or body.get("error") or message
            except ValueError:
                pass
            raise AuthError(res.status_code, message)
        if not res.content:
            return {}
        return res.json()

    def sign_up(self, email: str, password: str) -> dict:
        return self._request("POST", "/signup", json={"email": email, "password": password})

    def sign_in(self, email: str, password: str) -> dict:
        return self._request("POST", "/token?grant_type=password", json={"email": email, "password": password})

    def get_user(self, access_token: str) -> dict:
        return self._request("GET", "/user", access_token=access_token)

    def recover(self, email: str) -> dict:
        return self._request("POST", "/recover", json={"email": email})

    def update_password(self, access_token: str, password: str) -> dict:
        return self._request("PUT", "/user", json={"password": password}, access_token=access_token)


def build_auth(client: httpx.Client | None = None) -> SupabaseAuth | None:
    settings = get_settings()
    if not settings.supabase_url or not settings.supabase_anon_key:
        return None
    return SupabaseAuth(settings.supabase_url, settings.supabase_anon_key, client)
