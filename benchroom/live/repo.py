"""Persistence for live 1v1 moots. Mirrors `src/lib/live/repo.ts`.

A room and its transcript are ordinary documents in the shared store, so they
survive a restart. Signalling is not here — it is ephemeral and lives in
`signaling.py`.
"""

from __future__ import annotations

from typing import Any

from ..domain import now_iso
from ..storage import get_store, random_id


def create_live_room(room: dict[str, Any]) -> dict[str, Any]:
    now = now_iso()
    record = {**room, "createdAt": now, "updatedAt": now}
    return get_store().put("live_rooms", record)


def get_live_room(room_id: str) -> dict[str, Any] | None:
    return get_store().get("live_rooms", room_id)


def update_live_room(room_id: str, patch: dict[str, Any]) -> dict[str, Any] | None:
    existing = get_live_room(room_id)
    if not existing:
        return None
    record = {
        **existing,
        **patch,
        "id": existing["id"],
        "updatedAt": now_iso(),
    }
    return get_store().put("live_rooms", record)


def list_live_rooms() -> list[dict[str, Any]]:
    rooms = get_store().list("live_rooms")
    return sorted(rooms, key=lambda r: r.get("createdAt", ""), reverse=True)


def list_live_messages(room_id: str) -> list[dict[str, Any]]:
    messages = [
        m for m in get_store().list("live_messages") if m.get("roomId") == room_id
    ]
    return sorted(messages, key=lambda m: m.get("index", 0))


def append_live_message(message: dict[str, Any]) -> dict[str, Any]:
    existing = list_live_messages(message["roomId"])
    record = {
        **message,
        "id": random_id("lvm"),
        "index": len(existing),
        "createdAt": now_iso(),
    }
    return get_store().put("live_messages", record)


def delete_live_room(room_id: str) -> None:
    get_store().remove_where("live_messages", lambda d: d.get("roomId") == room_id)
    get_store().remove("live_rooms", room_id)
