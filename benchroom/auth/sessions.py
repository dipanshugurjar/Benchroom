"""Opaque-token sessions.

A faithful port of ``src/lib/auth/session.ts`` to FastAPI.

The cookie holds only a random identifier; the session record lives on the
server, so a stolen cookie can be revoked and no user data is readable from the
token. The cookie is HttpOnly, SameSite=Lax and Secure in production.
"""

from __future__ import annotations

from fastapi import Request, Response

from ..config import settings
from ..storage import repo

SESSION_COOKIE = settings.session_cookie
TTL_DAYS = 30

_COOKIE_ATTRS = {
    "httponly": True,
    "samesite": "lax",
    "path": "/",
}


def establish_session(
    response: Response, user_id: str, user_agent: str | None = None
) -> dict:
    record = repo.create_auth_session(
        user_id=user_id, ttl_days=TTL_DAYS, user_agent=user_agent
    )
    response.set_cookie(
        SESSION_COOKIE,
        record["id"],
        max_age=TTL_DAYS * 24 * 60 * 60,
        secure=settings.is_production,
        **_COOKIE_ATTRS,
    )
    return record


def destroy_session(request: Request, response: Response) -> None:
    token = request.cookies.get(SESSION_COOKIE)
    if token:
        repo.delete_auth_session(token)
    response.set_cookie(
        SESSION_COOKIE,
        "",
        max_age=0,
        secure=settings.is_production,
        **_COOKIE_ATTRS,
    )


def get_current_user(request: Request) -> dict | None:
    token = request.cookies.get(SESSION_COOKIE)
    if not token:
        return None

    session = repo.get_auth_session(token)
    if not session:
        return None

    return repo.find_user_by_id(session["userId"])


def get_current_public_user(request: Request) -> dict | None:
    user = get_current_user(request)
    return repo.to_public_user(user) if user else None
