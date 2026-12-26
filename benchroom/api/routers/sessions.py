"""Practice session routes.

Mirrors ``src/app/api/sessions/route.ts`` and ``.../sessions/[id]/route.ts``.
"""

from __future__ import annotations

from fastapi import APIRouter, Request

from ...auth.sessions import get_current_user
from ...data import get_case
from ...session.runtime import start_session
from ...storage import repo
from ..http import bad_request, body, not_found, ok, server_error, unauthorized
from ..schemas import PracticeConfig, SessionPatch

router = APIRouter()


@router.get("/sessions")
async def list_sessions(request: Request):
    user = get_current_user(request)
    if not user:
        return unauthorized()

    try:
        sessions = repo.list_moot_sessions(user["id"])
        scorecards = repo.list_scorecards(user["id"])
        by_session = {s["sessionId"]: s for s in scorecards}

        results = []
        for s in sessions:
            sc = by_session.get(s["id"])
            results.append(
                {
                    "id": s["id"],
                    "status": s["status"],
                    "engine": s["engine"],
                    "providerLabel": s["providerLabel"],
                    "startedAt": s["startedAt"],
                    "endedAt": s.get("endedAt"),
                    "elapsedSeconds": s["elapsedSeconds"],
                    "config": s["config"],
                    "caseSnapshot": s["caseSnapshot"],
                    "coveredIssueCount": len(s["coveredIssueIds"]),
                    "scorecard": (
                        {"overall": sc["overall"], "scoredMax": sc["scoredMax"]}
                        if sc
                        else None
                    ),
                }
            )
        return ok({"sessions": results})
    except Exception as err:  # noqa: BLE001
        return server_error(err, "session list")


@router.post("/sessions")
async def create_session(request: Request):
    user = get_current_user(request)
    if not user:
        return unauthorized()

    data = await body(request, PracticeConfig)

    moot_case = get_case(data.caseSlug)
    if not moot_case:
        return bad_request("That case is not in the Benchroom library.")
    if data.userRole not in moot_case["roles"]:
        return bad_request("That role does not arise on the facts of this case.")

    config = {
        "caseSlug": data.caseSlug,
        "userRole": data.userRole,
        "aiRole": data.aiRole,
        "difficulty": data.difficulty,
        "mode": data.mode,
        "durationMinutes": data.durationMinutes,
        "hideJudgment": data.hideJudgment,
        "cameraEnabled": data.mode == "voice-camera" and bool(data.cameraEnabled),
        "recordingConsent": bool(data.recordingConsent),
    }

    try:
        result = await start_session(user["id"], config)
        return ok(
            {
                "session": result["session"],
                "turns": result["turns"],
                "notice": result["notice"],
            },
            status_code=201,
        )
    except Exception as err:  # noqa: BLE001
        return server_error(err, "session create")


@router.get("/sessions/{session_id}")
async def read_session(session_id: str, request: Request):
    user = get_current_user(request)
    if not user:
        return unauthorized()

    try:
        session = repo.get_moot_session(session_id)
        if not session or session.get("userId") != user["id"]:
            return not_found("That session does not exist.")

        turns = repo.list_turns(session_id)
        scorecard = repo.get_scorecard_by_session(session_id)
        return ok({"session": session, "turns": turns, "scorecard": scorecard})
    except Exception as err:  # noqa: BLE001
        return server_error(err, "session read")


@router.patch("/sessions/{session_id}")
async def patch_session(session_id: str, request: Request):
    user = get_current_user(request)
    if not user:
        return unauthorized()

    data = await body(request, SessionPatch)

    try:
        session = repo.get_moot_session(session_id)
        if not session or session.get("userId") != user["id"]:
            return not_found("That session does not exist.")

        patch: dict = {}
        if data.notes is not None:
            patch["notes"] = data.notes
        if data.elapsedSeconds is not None:
            patch["elapsedSeconds"] = data.elapsedSeconds
        if data.status:
            patch["status"] = data.status
        if data.presentation is not None:
            patch["presentation"] = data.presentation.model_dump()

        updated = repo.update_moot_session(session_id, patch)
        return ok({"session": updated})
    except Exception as err:  # noqa: BLE001
        return server_error(err, "session update")


@router.delete("/sessions/{session_id}")
async def delete_session(session_id: str, request: Request):
    user = get_current_user(request)
    if not user:
        return unauthorized()

    try:
        session = repo.get_moot_session(session_id)
        if not session or session.get("userId") != user["id"]:
            return not_found("That session does not exist.")
        repo.delete_moot_session(session_id)
        return ok({"deleted": True})
    except Exception as err:  # noqa: BLE001
        return server_error(err, "session delete")
