"""Live signalling and presence hub. Mirrors `src/lib/live/signaling.ts`.

WebRTC needs a place for two browsers to exchange offers, answers and ICE
candidates. The original keeps that exchange in Node module memory; this port
keeps an equivalent module-level hub guarded by a lock. Signalling messages are
deliberately ephemeral — they are pruned after `SIGNAL_TTL_MS` and never written
to storage. As in the original, the hub is per-process.
"""

from __future__ import annotations

import threading
import time
from typing import Any

from ..domain import now_iso, parse_iso

# A participant is shown as online for this long after their last poll.
ONLINE_WINDOW_MS = 7000
# Signalling messages older than this are dropped.
SIGNAL_TTL_MS = 90_000

_LOCK = threading.Lock()
_HUB: dict[str, Any] = {"seq": 0, "signals": {}, "presence": {}}


def _epoch_ms(value: str) -> int:
    dt = parse_iso(value)
    return int(dt.timestamp() * 1000) if dt else 0


def _prune(signals: list[dict[str, Any]]) -> list[dict[str, Any]]:
    cutoff = int(time.time() * 1000) - SIGNAL_TTL_MS
    return [s for s in signals if _epoch_ms(s.get("createdAt", "")) >= cutoff]


def push_signal(*, room_id: str, from_id: str, to_id: str | None, kind: str, payload: Any) -> dict[str, Any]:
    with _LOCK:
        _HUB["seq"] += 1
        signal = {
            "seq": _HUB["seq"],
            "roomId": room_id,
            "fromId": from_id,
            "toId": to_id if to_id is not None else None,
            "kind": kind,
            "payload": payload if payload is not None else None,
            "createdAt": now_iso(),
        }
        current = _HUB["signals"].get(room_id, [])
        _HUB["signals"][room_id] = _prune([*current, signal])
        return signal


def signals_since(room_id: str, viewer_id: str, after_seq: int) -> list[dict[str, Any]]:
    """Signals addressed to a viewer (or broadcast) after a cursor.

    A peer never receives its own signals back.
    """
    with _LOCK:
        signals = _prune(_HUB["signals"].get(room_id, []))
    return [
        s
        for s in signals
        if s["seq"] > after_seq
        and s["fromId"] != viewer_id
        and (s["toId"] is None or s["toId"] == viewer_id)
    ]


def touch_presence(room_id: str, participant_id: str) -> None:
    with _LOCK:
        rooms = _HUB["presence"].get(room_id)
        if rooms is None:
            rooms = {}
            _HUB["presence"][room_id] = rooms
        rooms[participant_id] = int(time.time() * 1000)


def remove_presence(room_id: str, participant_id: str) -> None:
    """Drop a participant from presence immediately, e.g. when they leave."""
    with _LOCK:
        _HUB["presence"].get(room_id, {}).pop(participant_id, None)


def is_online(room_id: str, participant_id: str) -> bool:
    with _LOCK:
        seen = _HUB["presence"].get(room_id, {}).get(participant_id)
    return isinstance(seen, int) and int(time.time() * 1000) - seen < ONLINE_WINDOW_MS


def clear_room(room_id: str) -> None:
    with _LOCK:
        _HUB["signals"].pop(room_id, None)
        _HUB["presence"].pop(room_id, None)
