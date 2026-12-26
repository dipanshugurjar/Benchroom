"""Repositories built on the storage adapter. Mirrors `src/lib/db/repo.ts`."""

from __future__ import annotations

import hashlib
import secrets
from typing import Any

from ..domain import DEFAULT_PREFERENCES, now_iso, parse_iso
from .store import get_store, random_id


def to_public_user(user: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": user["id"],
        "email": user["email"],
        "name": user["name"],
        "provider": user["provider"],
        "createdAt": user["createdAt"],
        "preferences": {**DEFAULT_PREFERENCES, **user.get("preferences", {})},
    }


# --------------------------------------------------------------------------
# Users
# --------------------------------------------------------------------------


def find_user_by_email(email: str) -> dict[str, Any] | None:
    normalised = email.strip().lower()
    return next(
        (u for u in get_store().list("users") if u.get("email") == normalised), None
    )


def find_user_by_id(user_id: str) -> dict[str, Any] | None:
    return get_store().get("users", user_id)


def find_user_by_google_id(google_id: str) -> dict[str, Any] | None:
    return next(
        (u for u in get_store().list("users") if u.get("googleId") == google_id), None
    )


def create_user(
    *,
    email: str,
    name: str,
    password_hash: str | None = None,
    provider: str = "password",
    google_id: str | None = None,
) -> dict[str, Any]:
    now = now_iso()
    user = {
        "id": random_id("usr"),
        "email": email.strip().lower(),
        "name": (name.strip() or email.split("@")[0]),
        "passwordHash": password_hash,
        "provider": provider,
        "googleId": google_id,
        "createdAt": now,
        "updatedAt": now,
        "preferences": dict(DEFAULT_PREFERENCES),
    }
    return get_store().put("users", user)


def update_user(user_id: str, patch: dict[str, Any]) -> dict[str, Any] | None:
    existing = find_user_by_id(user_id)
    if not existing:
        return None
    prefs_patch = patch.pop("preferences", None)
    updated = {**existing, **patch}
    if prefs_patch is not None:
        updated["preferences"] = {**existing.get("preferences", {}), **prefs_patch}
    updated["id"] = existing["id"]
    updated["updatedAt"] = now_iso()
    return get_store().put("users", updated)


# --------------------------------------------------------------------------
# Auth sessions
# --------------------------------------------------------------------------


def create_auth_session(
    *, user_id: str, ttl_days: int, user_agent: str | None = None
) -> dict[str, Any]:
    from datetime import datetime, timedelta, timezone

    now = datetime.now(timezone.utc)
    record = {
        "id": random_id("ses"),
        "userId": user_id,
        "createdAt": now.isoformat(timespec="milliseconds").replace("+00:00", "Z"),
        "expiresAt": (now + timedelta(days=ttl_days))
        .isoformat(timespec="milliseconds")
        .replace("+00:00", "Z"),
        "userAgent": (user_agent or "")[:200],
    }
    return get_store().put("auth_sessions", record)


def get_auth_session(session_id: str) -> dict[str, Any] | None:
    record = get_store().get("auth_sessions", session_id)
    if not record:
        return None
    exp = parse_iso(record.get("expiresAt"))
    from datetime import datetime, timezone

    if exp and exp < datetime.now(timezone.utc):
        get_store().remove("auth_sessions", session_id)
        return None
    return record


def delete_auth_session(session_id: str) -> None:
    get_store().remove("auth_sessions", session_id)


def delete_auth_sessions_for_user(user_id: str) -> None:
    get_store().remove_where("auth_sessions", lambda d: d.get("userId") == user_id)


# --------------------------------------------------------------------------
# Password resets
# --------------------------------------------------------------------------


def hash_reset_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def create_password_reset(user_id: str, ttl_minutes: int = 60) -> tuple[str, dict[str, Any]]:
    from datetime import datetime, timedelta, timezone

    token = secrets.token_urlsafe(32)
    now = datetime.now(timezone.utc)
    record = {
        "id": random_id("rst"),
        "userId": user_id,
        "tokenHash": hash_reset_token(token),
        "createdAt": now.isoformat(timespec="milliseconds").replace("+00:00", "Z"),
        "expiresAt": (now + timedelta(minutes=ttl_minutes))
        .isoformat(timespec="milliseconds")
        .replace("+00:00", "Z"),
    }
    get_store().put("password_resets", record)
    return token, record


def get_password_reset_by_token(token: str) -> dict[str, Any] | None:
    from datetime import datetime, timezone

    token_hash = hash_reset_token(token)
    record = next(
        (r for r in get_store().list("password_resets") if r.get("tokenHash") == token_hash),
        None,
    )
    if not record or record.get("usedAt"):
        return None
    exp = parse_iso(record.get("expiresAt"))
    if exp and exp < datetime.now(timezone.utc):
        return None
    return record


def mark_password_reset_used(reset_id: str) -> None:
    record = get_store().get("password_resets", reset_id)
    if not record:
        return
    record["usedAt"] = now_iso()
    get_store().put("password_resets", record)


def delete_password_resets_for_user(user_id: str) -> None:
    get_store().remove_where("password_resets", lambda d: d.get("userId") == user_id)


# --------------------------------------------------------------------------
# Bookmarks
# --------------------------------------------------------------------------


def list_bookmarks(user_id: str) -> list[dict[str, Any]]:
    items = [b for b in get_store().list("bookmarks") if b.get("userId") == user_id]
    return sorted(items, key=lambda b: b.get("createdAt", ""), reverse=True)


def bookmarked_slugs(user_id: str) -> set[str]:
    return {b["caseSlug"] for b in list_bookmarks(user_id)}


def set_bookmark(user_id: str, case_slug: str, bookmarked: bool) -> dict[str, bool]:
    existing = next(
        (
            b
            for b in get_store().list("bookmarks")
            if b.get("userId") == user_id and b.get("caseSlug") == case_slug
        ),
        None,
    )
    if not bookmarked:
        if existing:
            get_store().remove("bookmarks", existing["id"])
        return {"bookmarked": False}
    if existing:
        return {"bookmarked": True}
    get_store().put(
        "bookmarks",
        {
            "id": random_id("bmk"),
            "userId": user_id,
            "caseSlug": case_slug,
            "createdAt": now_iso(),
        },
    )
    return {"bookmarked": True}


# --------------------------------------------------------------------------
# Moot sessions
# --------------------------------------------------------------------------


def create_moot_session(session: dict[str, Any]) -> dict[str, Any]:
    now = now_iso()
    record = {**session, "id": random_id("mts"), "createdAt": now, "updatedAt": now}
    return get_store().put("moot_sessions", record)


def get_moot_session(session_id: str) -> dict[str, Any] | None:
    return get_store().get("moot_sessions", session_id)


def list_moot_sessions(user_id: str) -> list[dict[str, Any]]:
    items = [s for s in get_store().list("moot_sessions") if s.get("userId") == user_id]
    return sorted(items, key=lambda s: s.get("createdAt", ""), reverse=True)


def update_moot_session(session_id: str, patch: dict[str, Any]) -> dict[str, Any] | None:
    existing = get_moot_session(session_id)
    if not existing:
        return None
    updated = {**existing, **patch}
    updated["id"] = existing["id"]
    updated["userId"] = existing["userId"]
    updated["updatedAt"] = now_iso()
    return get_store().put("moot_sessions", updated)


def delete_moot_session(session_id: str) -> None:
    get_store().remove_where("turns", lambda d: d.get("sessionId") == session_id)
    get_store().remove_where("scorecards", lambda d: d.get("sessionId") == session_id)
    get_store().remove("moot_sessions", session_id)


def delete_all_moot_sessions(user_id: str) -> int:
    sessions = list_moot_sessions(user_id)
    for s in sessions:
        delete_moot_session(s["id"])
    return len(sessions)


# --------------------------------------------------------------------------
# Turns
# --------------------------------------------------------------------------


def append_turn(turn: dict[str, Any]) -> dict[str, Any]:
    record = {**turn, "id": random_id("trn"), "createdAt": now_iso()}
    return get_store().put("turns", record)


def list_turns(session_id: str) -> list[dict[str, Any]]:
    items = [t for t in get_store().list("turns") if t.get("sessionId") == session_id]
    return sorted(items, key=lambda t: (t.get("index", 0), t.get("createdAt", "")))


# --------------------------------------------------------------------------
# Scorecards
# --------------------------------------------------------------------------


def save_scorecard(scorecard: dict[str, Any]) -> dict[str, Any]:
    record = {**scorecard, "id": random_id("scr"), "createdAt": now_iso()}
    existing = get_scorecard_by_session(scorecard["sessionId"])
    if existing:
        get_store().remove("scorecards", existing["id"])
    return get_store().put("scorecards", record)


def get_scorecard_by_session(session_id: str) -> dict[str, Any] | None:
    return next(
        (s for s in get_store().list("scorecards") if s.get("sessionId") == session_id),
        None,
    )


def list_scorecards(user_id: str) -> list[dict[str, Any]]:
    items = [s for s in get_store().list("scorecards") if s.get("userId") == user_id]
    return sorted(items, key=lambda s: s.get("createdAt", ""), reverse=True)


# --------------------------------------------------------------------------
# Account deletion
# --------------------------------------------------------------------------


def erase_user(user_id: str) -> None:
    session_ids = {s["id"] for s in list_moot_sessions(user_id)}
    store = get_store()
    store.remove_where("turns", lambda d: d.get("sessionId") in session_ids)
    store.remove_where("scorecards", lambda d: d.get("sessionId") in session_ids)
    store.remove_where("moot_sessions", lambda d: d.get("userId") == user_id)
    store.remove_where("bookmarks", lambda d: d.get("userId") == user_id)
    store.remove_where("password_resets", lambda d: d.get("userId") == user_id)
    store.remove_where("auth_sessions", lambda d: d.get("userId") == user_id)
    store.remove("users", user_id)


def erase_practice_history(user_id: str) -> None:
    session_ids = {s["id"] for s in list_moot_sessions(user_id)}
    store = get_store()
    store.remove_where("turns", lambda d: d.get("sessionId") in session_ids)
    store.remove_where("scorecards", lambda d: d.get("sessionId") in session_ids)
    store.remove_where("moot_sessions", lambda d: d.get("userId") == user_id)


def export_user_data(user_id: str) -> dict[str, Any]:
    user = find_user_by_id(user_id)
    sessions = list_moot_sessions(user_id)
    session_ids = {s["id"] for s in sessions}
    turns = sorted(
        (t for t in get_store().list("turns") if t.get("sessionId") in session_ids),
        key=lambda t: t.get("index", 0),
    )
    return {
        "exportedAt": now_iso(),
        "notice": (
            "This export contains everything Benchroom stores for your account. "
            "Microphone audio and camera video are never stored."
        ),
        "account": to_public_user(user) if user else None,
        "sessions": sessions,
        "turns": turns,
        "scorecards": list_scorecards(user_id),
        "bookmarks": list_bookmarks(user_id),
    }
