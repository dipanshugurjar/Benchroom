"""Live moot service. Mirrors `src/lib/live/service.ts`.

Owns the lifecycle of a two-seat room: creating it, seating the two counsel,
relaying their submissions to each other and to the bench, and closing it with
the judge's ruling. Every read returns a public room so a participant's seat
secret can never leak to the other side.
"""

from __future__ import annotations

import secrets
import time
from typing import Any

from ..ai.live_judge import LIVE_JUDGE_ID, judge_interject, judge_opening, judge_ruling
from ..config import settings
from ..domain import LIVE_SIDE_LABELS, LIVE_SIDES, now_iso, parse_iso
from ..storage import random_id
from .repo import (
    append_live_message,
    create_live_room,
    get_live_room,
    list_live_messages,
    list_live_rooms,
    update_live_room,
)
from .signaling import (
    ONLINE_WINDOW_MS,
    is_online,
    push_signal,
    remove_presence,
    signals_since,
    touch_presence,
)

CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"

# The demo-engine module is not part of this port; the disclosure string is
# reproduced here so the join notice stays faithful to `demo-engine.ts`.
DEMO_ENGINE_DISCLOSURE = (
    "Demo mode is active: no AI credential is configured, so turns are composed "
    "by Benchroom's deterministic engine from the verified case material and from "
    "what you actually wrote. It is not a language model and its questions are "
    "drawn from a fixed set. Add an API key to enable live AI."
)


def _epoch_ms(value: str | None) -> int:
    dt = parse_iso(value)
    return int(dt.timestamp() * 1000) if dt else 0


def _current_engine() -> str:
    """The engine a new room starts on: ``live`` when a credential is configured.

    Mirrors ``describeProvider().engine`` from ``provider.ts``. The provider
    module is not part of this port, so the environment is inspected directly.
    """
    requested = (settings.ai_provider or "auto").lower()
    has_openai = bool(settings.openai_api_key)
    has_groq = bool(settings.groq_api_key)
    has_anthropic = bool(settings.anthropic_api_key)
    if requested == "openai":
        return "live" if has_openai else "demo"
    if requested == "groq":
        return "live" if has_groq else "demo"
    if requested == "anthropic":
        return "live" if has_anthropic else "demo"
    return "live" if (has_openai or has_anthropic or has_groq) else "demo"


def _generate_room_code(length: int = 6) -> str:
    raw = secrets.token_bytes(length)
    return "".join(CODE_ALPHABET[b % len(CODE_ALPHABET)] for b in raw)


def _unique_room_code() -> str:
    for _ in range(6):
        code = _generate_room_code()
        if not get_live_room(code):
            return code
    return _generate_room_code(8)


def _recently_joined(participant: dict[str, Any]) -> bool:
    return int(time.time() * 1000) - _epoch_ms(participant.get("joinedAt")) < ONLINE_WINDOW_MS


def to_public_room(room: dict[str, Any]) -> dict[str, Any]:
    taken = {p["side"] for p in room["participants"]}
    public = {
        "id": room["id"],
        "topic": room["topic"],
        "status": room["status"],
        "visibility": room["visibility"],
        "hostId": room["hostId"],
        "participants": [
            {
                "id": p["id"],
                "name": p["name"],
                "side": p["side"],
                "isHost": p["isHost"],
                "micOn": p["micOn"],
                "cameraOn": p["cameraOn"],
                "online": is_online(room["id"], p["id"]) or _recently_joined(p),
            }
            for p in room["participants"]
        ],
        "openSeats": [s for s in LIVE_SIDES if s not in taken],
        "engine": room["engine"],
        "createdAt": room["createdAt"],
        "updatedAt": room["updatedAt"],
    }
    if room.get("endedAt") is not None:
        public["endedAt"] = room["endedAt"]
    if room.get("ruling") is not None:
        public["ruling"] = room["ruling"]
    return public


def _post(room_id: str, message: dict[str, Any]) -> dict[str, Any]:
    return append_live_message({**message, "roomId": room_id})


def _system_message(text: str) -> dict[str, Any]:
    return {
        "authorId": "system",
        "authorLabel": "Courtroom",
        "role": "system",
        "kind": "system",
        "text": text,
    }


def _judge_message(text: str) -> dict[str, Any]:
    return {
        "authorId": LIVE_JUDGE_ID,
        "authorLabel": "The Bench",
        "role": "assistant",
        "kind": "judge",
        "text": text,
    }


# --------------------------------------------------------------------------
# Lifecycle
# --------------------------------------------------------------------------


async def create_room(input: dict[str, Any]) -> dict[str, Any]:
    room_id = _unique_room_code()
    now = now_iso()
    host = {
        "id": random_id("lp"),
        "secret": random_id("lps"),
        "name": (input["name"].strip()[:60]) or "Counsel",
        "side": input["side"],
        "isHost": True,
        "joinedAt": now,
        "lastSeen": now,
        "micOn": True,
        "cameraOn": True,
    }

    room = create_live_room(
        {
            "id": room_id,
            "topic": input["topic"],
            "status": "waiting",
            "visibility": input.get("visibility") or "public",
            "hostId": host["id"],
            "participants": [host],
            "coveredIssueIds": [],
            "engine": _current_engine(),
        }
    )

    touch_presence(room["id"], host["id"])
    return {"room": room, "seat": {"participantId": host["id"], "secret": host["secret"]}}


def authenticate(room: dict[str, Any], participant_id: str | None, secret: str | None) -> dict[str, Any] | None:
    if not participant_id or not secret:
        return None
    for p in room["participants"]:
        if p["id"] == participant_id and p["secret"] == secret:
            return p
    return None


async def list_open_rooms() -> list[dict[str, Any]]:
    rooms = list_live_rooms()
    open_rooms = [
        r
        for r in rooms
        if r["visibility"] == "public"
        and r["status"] != "ended"
        and len(r["participants"]) < 2
        # A room still waiting for its second counsel only shows while the host
        # is actually present, so abandoned rooms never linger in the lobby.
        and (
            r["status"] != "waiting"
            or any(
                is_online(r["id"], p["id"]) or _recently_joined(p)
                for p in r["participants"]
            )
        )
    ]
    return [to_public_room(r) for r in open_rooms]


async def join_room(room_id: str, input: dict[str, Any]) -> dict[str, Any]:
    room = get_live_room(room_id)
    if not room:
        return {"ok": False, "status": 404, "error": "That moot room does not exist."}
    if room["status"] == "ended":
        return {"ok": False, "status": 409, "error": "That moot has already ended."}
    if len(room["participants"]) >= 2:
        return {"ok": False, "status": 409, "error": "Both seats in that moot are already taken."}
    if any(p["side"] == input["side"] for p in room["participants"]):
        return {
            "ok": False,
            "status": 409,
            "error": f"The {LIVE_SIDE_LABELS[input['side']]} seat is already taken.",
        }

    now = now_iso()
    participant = {
        "id": random_id("lp"),
        "secret": random_id("lps"),
        "name": (input["name"].strip()[:60]) or "Counsel",
        "side": input["side"],
        "isHost": False,
        "joinedAt": now,
        "lastSeen": now,
        "micOn": True,
        "cameraOn": True,
    }

    participants = [*room["participants"], participant]
    becomes_live = len(participants) == 2 and room["status"] == "waiting"

    updated = update_live_room(
        room_id,
        {"participants": participants, "status": "live" if becomes_live else room["status"]},
    )
    if not updated:
        return {"ok": False, "status": 500, "error": "The moot could not be updated."}

    touch_presence(room_id, participant["id"])

    _post(room_id, _system_message(f"{participant['name']} joined for the {LIVE_SIDE_LABELS[input['side']]}."))

    if becomes_live:
        opening = await judge_opening(room["topic"])
        _post(room_id, _judge_message(opening["say"]))
        if opening["engine"] == "demo":
            _post(room_id, _system_message(f"Demo mode. {DEMO_ENGINE_DISCLOSURE}"))
        updated = update_live_room(room_id, {"engine": opening["engine"]}) or updated

    return {
        "ok": True,
        "room": updated,
        "seat": {"participantId": participant["id"], "secret": participant["secret"]},
    }


async def leave_room(room_id: str, participant_id: str) -> dict[str, Any] | None:
    room = get_live_room(room_id)
    if not room:
        return None
    leaving = next((p for p in room["participants"] if p["id"] == participant_id), None)
    if not leaving:
        return room

    participants = [p for p in room["participants"] if p["id"] != participant_id]
    updated = update_live_room(
        room_id,
        {"participants": participants, "status": "ended" if room["status"] == "ended" else "waiting"},
    )

    remove_presence(room_id, participant_id)
    _post(room_id, _system_message(f"{leaving['name']} left the courtroom."))
    return updated


async def end_room(room_id: str, participant_id: str, ruling: dict[str, Any] | None) -> dict[str, Any] | None:
    room = get_live_room(room_id)
    if not room:
        return None
    actor = next((p for p in room["participants"] if p["id"] == participant_id), None)
    if not actor:
        return None

    if ruling and ruling.get("say"):
        _post(room_id, _judge_message(ruling["say"]))

    now = now_iso()
    return update_live_room(
        room_id,
        {
            "status": "ended",
            "endedAt": now,
            "ruling": ruling.get("say") if ruling else None,
            "engine": (ruling.get("engine") if ruling else None) or room["engine"],
        },
    )


# --------------------------------------------------------------------------
# Turn-taking
# --------------------------------------------------------------------------


async def post_chat(
    room_id: str,
    participant: dict[str, Any],
    text: str,
    kind: str = "submission",
) -> dict[str, Any]:
    return _post(
        room_id,
        {
            "authorId": participant["id"],
            "authorLabel": participant["name"],
            "side": participant["side"],
            "role": "user",
            "kind": kind,
            "text": text,
        },
    )


def _transcript_from(messages: list[dict[str, Any]]) -> list[dict[str, Any]]:
    turns = []
    for m in messages:
        if m["kind"] not in ("submission", "judge"):
            continue
        side = m.get("side")
        turns.append(
            {
                "side": side,
                "speaker": "The Bench"
                if m["authorId"] == LIVE_JUDGE_ID
                else (LIVE_SIDE_LABELS[side] if side else m["authorLabel"]),
                "text": m["text"],
            }
        )
    return turns


async def ask_bench(room_id: str, participant: dict[str, Any]) -> dict[str, Any] | None:
    """Invite the bench to press a point in the light of everything said so far."""
    room = get_live_room(room_id)
    if not room:
        return None
    messages = list_live_messages(room_id)
    result = await judge_interject(room["topic"], _transcript_from(messages), participant["side"])
    message = _post(room_id, _judge_message(result["say"]))
    return {"message": message, "engine": result["engine"]}


async def build_ruling(room_id: str) -> dict[str, Any] | None:
    room = get_live_room(room_id)
    if not room:
        return None
    messages = list_live_messages(room_id)
    result = await judge_ruling(room["topic"], _transcript_from(messages))
    return {"say": result["say"], "engine": result["engine"]}


# --------------------------------------------------------------------------
# Polling
# --------------------------------------------------------------------------


async def poll_room(room_id: str, participant_id: str, after_seq: int = 0) -> dict[str, Any] | None:
    room = get_live_room(room_id)
    if not room:
        return None
    touch_presence(room_id, participant_id)
    messages = list_live_messages(room_id)
    return {
        "room": to_public_room(room),
        "messages": messages,
        "messageCursor": len(messages),
        "signals": signals_since(room_id, participant_id, after_seq),
        "viewerId": participant_id,
    }


async def patch_self(
    room_id: str,
    participant_id: str,
    patch: dict[str, Any],
) -> dict[str, Any] | None:
    room = get_live_room(room_id)
    if not room:
        return None
    participants = []
    for p in room["participants"]:
        if p["id"] != participant_id:
            participants.append(p)
            continue
        updated_participant = dict(p)
        if patch.get("micOn") is not None:
            updated_participant["micOn"] = patch["micOn"]
        if patch.get("cameraOn") is not None:
            updated_participant["cameraOn"] = patch["cameraOn"]
        participants.append(updated_participant)
    return update_live_room(room_id, {"participants": participants})


def relay_signal(
    room_id: str,
    from_id: str,
    to_id: str | None,
    kind: str,
    payload: Any,
) -> None:
    push_signal(room_id=room_id, from_id=from_id, to_id=to_id, kind=kind, payload=payload)
    touch_presence(room_id, from_id)
