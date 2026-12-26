"""``POST /api/evaluate`` — produces the scorecard.

Mirrors ``src/app/api/evaluate/route.ts``. Signed in: the transcript is read from
storage. Guest: the transcript is supplied in the body and nothing is stored.
"""

from __future__ import annotations

from fastapi import APIRouter, Request

from ...auth.sessions import get_current_user
from ...data import get_case
from ...session.runtime import finish_session, guest_evaluate
from ..http import bad_request, body, ok, server_error, unauthorized
from ..schemas import EvaluateRequest

router = APIRouter()


@router.post("/evaluate")
async def evaluate(request: Request):
    data = await body(request, EvaluateRequest)

    try:
        if data.sessionId:
            user = get_current_user(request)
            if not user:
                return unauthorized()
            result = await finish_session(
                user["id"],
                data.sessionId,
                {
                    "elapsedSeconds": data.elapsedSeconds,
                    "notes": data.notes,
                    "presentation": (
                        data.presentation.model_dump() if data.presentation else None
                    ),
                },
            )
            if not result:
                return bad_request("That session does not exist, or it is not yours.")
            return ok(
                {
                    "scorecard": result["scorecard"],
                    "session": result["session"],
                    "persisted": True,
                }
            )

        if data.config is None or data.transcript is None:
            return bad_request(
                "A practice configuration and the transcript are required when no "
                "session is being saved."
            )

        moot_case = get_case(data.config.caseSlug)
        if not moot_case:
            return bad_request("That case is not in the Benchroom library.")

        scorecard = await guest_evaluate(
            {
                "config": data.config.model_dump(),
                "transcript": [t.model_dump() for t in data.transcript],
                "elapsedSeconds": data.elapsedSeconds,
                "notes": data.notes,
                "presentation": (
                    data.presentation.model_dump() if data.presentation else None
                ),
            }
        )

        return ok({"scorecard": scorecard, "session": None, "persisted": False})
    except Exception as err:  # noqa: BLE001
        return server_error(err, "evaluation")
