"""Google sign-in (OAuth 2.0 authorisation code flow).

A faithful port of ``src/lib/auth/google.ts``.

Optional: enabled only when GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are both
present. The client secret never leaves the server; the browser only ever
receives a redirect URL and an opaque, signed state value.
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import secrets
import time
from urllib.parse import urlencode

import httpx

from ..config import settings

AUTH_ENDPOINT = "https://accounts.google.com/o/oauth2/v2/auth"
TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token"
USERINFO_ENDPOINT = "https://openidconnect.googleapis.com/v1/userinfo"

_STATE_TTL_MS = 10 * 60 * 1000


def _b64url_encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _b64url_decode(value: str) -> bytes:
    padding = "=" * (-len(value) % 4)
    return base64.urlsafe_b64decode(value + padding)


def _now_ms() -> int:
    return int(time.time() * 1000)


def _mac(body: str) -> str:
    digest = hmac.new(
        settings.secret().encode("utf-8"), body.encode("utf-8"), hashlib.sha256
    ).digest()
    return _b64url_encode(digest)


def is_google_configured() -> bool:
    return settings.google_configured()


def using_fallback_secret() -> bool:
    return settings.using_fallback_secret()


def redirect_uri(origin: str) -> str:
    stored = (settings.google_redirect_uri or "").strip()
    return stored or f"{origin}/api/auth/google/callback"


def sign_state(return_to: str) -> str:
    payload = json.dumps(
        {
            "n": _b64url_encode(secrets.token_bytes(16)),
            "r": return_to,
            "e": _now_ms() + _STATE_TTL_MS,
        }
    )
    body = _b64url_encode(payload.encode("utf-8"))
    return f"{body}.{_mac(body)}"


def verify_state(state: str) -> dict | None:
    parts = state.split(".")
    body = parts[0] if len(parts) > 0 else ""
    mac = parts[1] if len(parts) > 1 else ""
    if not body or not mac:
        return None

    expected = _mac(body)
    a = mac.encode("utf-8")
    b = expected.encode("utf-8")
    if len(a) != len(b) or not hmac.compare_digest(a, b):
        return None

    try:
        parsed = json.loads(_b64url_decode(body).decode("utf-8"))
    except (ValueError, UnicodeDecodeError):
        return None

    expires = parsed.get("e")
    if not isinstance(expires, (int, float)) or isinstance(expires, bool):
        return None
    if expires < _now_ms():
        return None

    return_to = parsed.get("r")
    return {"returnTo": return_to if isinstance(return_to, str) else "/dashboard"}


def build_auth_url(origin: str, state: str) -> str:
    params = {
        "client_id": (settings.google_client_id or "").strip(),
        "redirect_uri": redirect_uri(origin),
        "response_type": "code",
        "scope": "openid email profile",
        "state": state,
        "access_type": "online",
        "prompt": "select_account",
    }
    return f"{AUTH_ENDPOINT}?{urlencode(params)}"


async def exchange_code_for_profile(code: str, origin: str) -> dict:
    async with httpx.AsyncClient() as client:
        token_res = await client.post(
            TOKEN_ENDPOINT,
            data={
                "code": code,
                "client_id": (settings.google_client_id or "").strip(),
                "client_secret": (settings.google_client_secret or "").strip(),
                "redirect_uri": redirect_uri(origin),
                "grant_type": "authorization_code",
            },
            headers={"Content-Type": "application/x-www-form-urlencoded"},
        )

        if not (200 <= token_res.status_code < 300):
            raise RuntimeError(f"Google token exchange failed ({token_res.status_code})")

        tokens = token_res.json()
        access_token = tokens.get("access_token")
        if not access_token:
            raise RuntimeError("Google did not return an access token")

        profile_res = await client.get(
            USERINFO_ENDPOINT,
            headers={"Authorization": f"Bearer {access_token}"},
        )
        if not (200 <= profile_res.status_code < 300):
            raise RuntimeError(f"Google profile request failed ({profile_res.status_code})")

        profile = profile_res.json()

    sub = profile.get("sub")
    email = profile.get("email")
    if not sub or not email:
        raise RuntimeError("Google profile was missing an identifier or email address")

    return {
        "sub": sub,
        "email": email,
        "name": profile.get("name") or email.split("@")[0],
        "emailVerified": bool(profile.get("email_verified")),
    }
