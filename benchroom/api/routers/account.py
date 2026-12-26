"""Account data routes.

Mirrors ``src/app/api/account/route.ts`` and ``.../account/history/route.ts``:

 - ``GET /api/account``     — full JSON export of everything held for the account
 - ``DELETE /api/account``  — irreversible account deletion
 - ``DELETE /api/account/history`` — clears practice history, keeps the account
"""

from __future__ import annotations

from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse

from ...auth.sessions import destroy_session, get_current_user
from ...storage import repo
from ..http import ok, server_error, unauthorized

router = APIRouter()


@router.get("/account")
async def export_account(request: Request):
    user = get_current_user(request)
    if not user:
        return unauthorized()

    try:
        data = repo.export_user_data(user["id"])
        return JSONResponse(
            data,
            headers={
                "Content-Disposition": (
                    f'attachment; filename="benchroom-export-{user["id"]}.json"'
                )
            },
        )
    except Exception as err:  # noqa: BLE001
        return server_error(err, "account export")


@router.delete("/account")
async def delete_account(request: Request):
    user = get_current_user(request)
    if not user:
        return unauthorized()

    try:
        repo.erase_user(user["id"])
        response = JSONResponse({"deleted": True})
        destroy_session(request, response)
        return response
    except Exception as err:  # noqa: BLE001
        return server_error(err, "account deletion")


@router.delete("/account/history")
async def clear_history(request: Request):
    user = get_current_user(request)
    if not user:
        return unauthorized()

    try:
        repo.erase_practice_history(user["id"])
        return ok({"cleared": True})
    except Exception as err:  # noqa: BLE001
        return server_error(err, "history deletion")
