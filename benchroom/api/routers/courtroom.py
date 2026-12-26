"""Courtroom routes.

Mirrors ``src/app/api/courtroom/opening/route.ts`` and
``.../courtroom/turn/route.ts``. Signed-in sessions persist their transcript;
guest sessions carry it in the request and never touch storage.
"""

from __future__ import annotations

from fastapi import APIRouter, Request

from ...auth.sessions import get_current_user
from ...data import get_case
from ...session.runtime import advance_session, guest_opening, guest_turn
from ..http import bad_request, body, ok, server_error, unauthorized
from ..schemas import PracticeConfig, TurnRequest

router = APIRouter()


@router.post("/courtroom/opening")
async def opening(request: Request):
    config = await body(request, PracticeConfig)

    moot_case = get_case(config.caseSlug)
    if not moot_case:
        return bad_request("That case is not in the Benchroom library.")
    if config.userRole not in moot_case["roles"]:
        return bad_request("That role does not arise on the facts of this case.")

    try:
        return ok(await guest_opening(config.model_dump()))
    except Exception as err:  # noqa: BLE001
        return server_error(err, "courtroom opening")


@router.post("/courtroom/turn")
async def turn(request: Request):
    data = await body(request, TurnRequest)

    try:
        if data.sessionId:
            user = get_current_user(request)
            if not user:
                return unauthorized()
            result = await advance_session(
                user["id"], data.sessionId, data.userText, data.mode
            )
            if not result:
                return bad_request("That session does not exist, or it is not yours.")
            return ok(result)

        if data.config is None or data.history is None:
            return bad_request(
                "A practice configuration and the conversation so far are required "
                "when no session is being saved."
            )

        config = data.config
        moot_case = get_case(config.caseSlug)
        if not moot_case:
            return bad_request("That case is not in the Benchroom library.")
        if config.userRole not in moot_case["roles"]:
            return bad_request("That role does not arise on the facts of this case.")

        result = await guest_turn(
            config=config.model_dump(),
            history=[t.model_dump() for t in data.history],
            covered_issue_ids=data.coveredIssueIds or [],
            user_text=data.userText,
        )
        return ok(result)
    except Exception as err:  # noqa: BLE001
        return server_error(err, "courtroom turn")
