"""Live 1v1 moot routes.

Mirrors ``src/app/api/live/rooms/**``. A seat's secret proves ownership of that
seat; every response returns a public room in which the secrets are stripped.
"""

from __future__ import annotations

from fastapi import APIRouter, Request

from ...ai.provider import describe_provider
from ...data import get_case
from ...live.repo import get_live_room
from ...live.service import (
    ask_bench,
    authenticate,
    build_ruling,
    count_active_sessions,
    create_room,
    end_room,
    join_room,
    leave_room,
    list_open_rooms,
    patch_self,
    poll_room,
    post_chat,
    relay_signal,
    to_public_room,
)
from ..http import (
    bad_request,
    body,
    fail,
    forbidden,
    not_found,
    ok,
    server_error,
)
from ..schemas import LiveCreate, LiveJoin, LiveMessage, LiveSeat, LiveSelf, LiveSignal

router = APIRouter()


# --------------------------------------------------------------------------
# Lobby
# --------------------------------------------------------------------------


@router.get("/live/rooms")
async def lobby():
    try:
        rooms = await list_open_rooms()
        return ok({"rooms": rooms, "engine": describe_provider().engine})
    except Exception as err:  # noqa: BLE001
        return server_error(err, "live lobby list")


@router.get("/live/presence")
async def presence():
    """A cheap count of live 1v1 sessions, for the site-wide live indicator."""
    try:
        return ok({"live": await count_active_sessions()})
    except Exception as err:  # noqa: BLE001
        return server_error(err, "live presence")


@router.post("/live/rooms")
async def open_room(request: Request):
    data = await body(request, LiveCreate)

    if data.topic.kind == "case":
        if not get_case(data.topic.caseSlug or ""):
            return bad_request("That case is not in the Benchroom library.")

    try:
        result = await create_room(data.model_dump())
        return ok(
            {
                "room": to_public_room(result["room"]),
                "seat": result["seat"],
            },
            status_code=201,
        )
    except Exception as err:  # noqa: BLE001
        return server_error(err, "live room create")


# --------------------------------------------------------------------------
# A single room
# --------------------------------------------------------------------------


@router.get("/live/rooms/{room_id}")
async def read_room(room_id: str):
    try:
        room = get_live_room(room_id)
        if not room:
            return not_found("That moot room does not exist.")
        return ok({"room": to_public_room(room)})
    except Exception as err:  # noqa: BLE001
        return server_error(err, "live room read")


@router.patch("/live/rooms/{room_id}")
async def update_room(room_id: str, request: Request):
    data = await body(request, LiveSelf)

    try:
        room = get_live_room(room_id)
        if not room:
            return not_found("That moot room does not exist.")
        me = authenticate(room, data.participantId, data.secret)
        if not me:
            return forbidden("That seat is not yours.")

        updated = await patch_self(
            room_id, me["id"], {"micOn": data.micOn, "cameraOn": data.cameraOn}
        )
        return ok({"room": to_public_room(updated) if updated else None})
    except Exception as err:  # noqa: BLE001
        return server_error(err, "live room patch")


@router.delete("/live/rooms/{room_id}")
async def leave(room_id: str, request: Request):
    data = await body(request, LiveSeat)

    try:
        room = get_live_room(room_id)
        if not room:
            return not_found("That moot room does not exist.")
        me = authenticate(room, data.participantId, data.secret)
        if not me:
            return forbidden("That seat is not yours.")

        updated = await leave_room(room_id, me["id"])
        return ok({"room": to_public_room(updated) if updated else None})
    except Exception as err:  # noqa: BLE001
        return server_error(err, "live room leave")


@router.post("/live/rooms/{room_id}/join")
async def join(room_id: str, request: Request):
    data = await body(request, LiveJoin)

    try:
        result = await join_room(room_id, data.model_dump())
        if not result["ok"]:
            return fail(result["status"], result["error"])
        return ok(
            {
                "room": to_public_room(result["room"]),
                "seat": result["seat"],
            }
        )
    except Exception as err:  # noqa: BLE001
        return server_error(err, "live room join")


@router.get("/live/rooms/{room_id}/poll")
async def poll(room_id: str, request: Request):
    params = request.query_params
    participant_id = params.get("participantId")
    secret = params.get("secret")
    try:
        after_seq = int(params.get("afterSeq") or "0")
    except ValueError:
        after_seq = 0

    try:
        room = get_live_room(room_id)
        if not room:
            return not_found("That moot room does not exist.")
        me = authenticate(room, participant_id, secret)
        if not me:
            return forbidden("That seat is not yours.")

        result = await poll_room(room_id, me["id"], after_seq)
        if not result:
            return not_found("That moot room does not exist.")
        return ok(result)
    except Exception as err:  # noqa: BLE001
        return server_error(err, "live room poll")


@router.post("/live/rooms/{room_id}/message")
async def message(room_id: str, request: Request):
    data = await body(request, LiveMessage)

    try:
        room = get_live_room(room_id)
        if not room:
            return not_found("That moot room does not exist.")
        me = authenticate(room, data.participantId, data.secret)
        if not me:
            return forbidden("That seat is not yours.")

        posted = await post_chat(room_id, me, data.text, data.kind or "submission")
        return ok({"message": posted}, status_code=201)
    except Exception as err:  # noqa: BLE001
        return server_error(err, "live message post")


@router.post("/live/rooms/{room_id}/signal")
async def signal(room_id: str, request: Request):
    data = await body(request, LiveSignal)

    try:
        room = get_live_room(room_id)
        if not room:
            return not_found("That moot room does not exist.")
        me = authenticate(room, data.participantId, data.secret)
        if not me:
            return forbidden("That seat is not yours.")

        relay_signal(room_id, me["id"], data.toId, data.kind, data.payload)
        return ok({"relayed": True})
    except Exception as err:  # noqa: BLE001
        return server_error(err, "live signal relay")


@router.post("/live/rooms/{room_id}/judge")
async def judge(room_id: str, request: Request):
    data = await body(request, LiveSeat)

    try:
        room = get_live_room(room_id)
        if not room:
            return not_found("That moot room does not exist.")
        me = authenticate(room, data.participantId, data.secret)
        if not me:
            return forbidden("That seat is not yours.")

        result = await ask_bench(room_id, me)
        return ok(
            {
                "message": result["message"] if result else None,
                "engine": result["engine"] if result else room["engine"],
            }
        )
    except Exception as err:  # noqa: BLE001
        return server_error(err, "live bench interject")


@router.post("/live/rooms/{room_id}/ruling")
async def ruling(room_id: str, request: Request):
    data = await body(request, LiveSeat)

    try:
        room = get_live_room(room_id)
        if not room:
            return not_found("That moot room does not exist.")
        me = authenticate(room, data.participantId, data.secret)
        if not me:
            return forbidden("That seat is not yours.")

        built = await build_ruling(room_id)
        updated = await end_room(room_id, me["id"], built)
        return ok(
            {
                "room": to_public_room(updated) if updated else None,
                "ruling": built,
            }
        )
    except Exception as err:  # noqa: BLE001
        return server_error(err, "live room ruling")
