"""Authentication routes.

Mirrors ``src/app/api/auth/**``:

 - ``POST /api/auth/signup``
 - ``POST /api/auth/login``
 - ``POST /api/auth/logout``
 - ``GET/PATCH /api/auth/me``
 - ``POST/PUT /api/auth/reset``
 - ``GET /api/auth/google`` and ``/api/auth/google/callback``
"""

from __future__ import annotations

import re
from typing import Any

from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse, RedirectResponse

from ...auth.google import (
    build_auth_url,
    exchange_code_for_profile,
    is_google_configured,
    sign_state,
    verify_state,
)
from ...auth.mail import mail_configured, send_reset_email
from ...auth.passwords import check_password_strength, hash_password, verify_password
from ...auth.sessions import (
    destroy_session,
    establish_session,
    get_current_public_user,
    get_current_user,
)
from ...domain import AI_ROLES, DIFFICULTIES, PRACTICE_MODES, safe_internal_path
from ...storage import repo
from ..http import (
    bad_request,
    body,
    fail,
    ok,
    request_origin,
    server_error,
    unauthorized,
)
from ..schemas import LoginRequest, ResetConfirm, ResetRequest, SignUpRequest, UpdateAccount

router = APIRouter()

_EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def is_email(value: str) -> bool:
    return bool(_EMAIL_RE.match((value or "").strip()))


def _user_agent(request: Request) -> str | None:
    return request.headers.get("user-agent") or None


# --------------------------------------------------------------------------
# Sign up / sign in / sign out
# --------------------------------------------------------------------------


@router.post("/auth/signup")
async def signup(request: Request):
    data = await body(request, SignUpRequest)
    name = (data.name or "").strip()
    email = data.email.strip()

    if not name:
        return bad_request("Enter your name.")
    if len(name) > 80:
        return bad_request("That name is too long.")
    if not is_email(email):
        return bad_request("That does not look like a valid email address.")

    ok_strength, problems = check_password_strength(data.password)
    if not ok_strength:
        return bad_request(" ".join(problems), {"problems": problems})

    try:
        existing = repo.find_user_by_email(email)
        if existing:
            return bad_request(
                "An account already exists for that email address. Sign in instead, "
                "or reset your password."
            )

        user = repo.create_user(
            email=email, name=name, password_hash=hash_password(data.password)
        )

        response = JSONResponse({"user": repo.to_public_user(user)}, status_code=201)
        establish_session(response, user["id"], _user_agent(request))
        return response
    except Exception as err:  # noqa: BLE001
        return server_error(err, "signup")


@router.post("/auth/login")
async def login(request: Request):
    data = await body(request, LoginRequest)
    email = data.email.strip()
    if not is_email(email):
        return fail(401, "Those credentials were not recognised.")

    try:
        user = repo.find_user_by_email(email)
        # One message for both cases: never reveal whether an account exists.
        if (
            not user
            or user.get("provider") != "password"
            or not verify_password(data.password, user.get("passwordHash"))
        ):
            return fail(401, "Those credentials were not recognised.")

        response = JSONResponse({"user": repo.to_public_user(user)})
        establish_session(response, user["id"], _user_agent(request))
        return response
    except Exception as err:  # noqa: BLE001
        return server_error(err, "login")


@router.post("/auth/logout")
async def logout(request: Request):
    try:
        response = JSONResponse({"signedOut": True})
        destroy_session(request, response)
        return response
    except Exception as err:  # noqa: BLE001
        return server_error(err, "logout")


# --------------------------------------------------------------------------
# Current user
# --------------------------------------------------------------------------


@router.get("/auth/me")
async def me(request: Request):
    try:
        return ok({"user": get_current_public_user(request)})
    except Exception as err:  # noqa: BLE001
        return server_error(err, "session lookup")


@router.patch("/auth/me")
async def patch_me(request: Request):
    current = get_current_user(request)
    if not current:
        return unauthorized()

    data = await body(request, UpdateAccount)

    clean_prefs: dict[str, Any] = {}
    prefs = data.preferences
    if prefs is not None:
        if prefs.theme:
            clean_prefs["theme"] = prefs.theme
        if isinstance(prefs.hideJudgmentWhilePractising, bool):
            clean_prefs["hideJudgmentWhilePractising"] = prefs.hideJudgmentWhilePractising
        if prefs.defaultDifficulty:
            if prefs.defaultDifficulty not in DIFFICULTIES:
                return bad_request("That difficulty level is not valid.")
            clean_prefs["defaultDifficulty"] = prefs.defaultDifficulty
        if prefs.defaultMode:
            if prefs.defaultMode not in PRACTICE_MODES:
                return bad_request("That practice mode is not valid.")
            clean_prefs["defaultMode"] = prefs.defaultMode
        if prefs.defaultAiRole:
            if prefs.defaultAiRole not in AI_ROLES:
                return bad_request("That courtroom role is not valid.")
            clean_prefs["defaultAiRole"] = prefs.defaultAiRole

    patch: dict[str, Any] = {}
    name = (data.name or "").strip()
    if name:
        patch["name"] = name
    if clean_prefs:
        patch["preferences"] = clean_prefs

    try:
        updated = repo.update_user(current["id"], patch)
        if not updated:
            return unauthorized()
        return ok({"user": repo.to_public_user(updated)})
    except Exception as err:  # noqa: BLE001
        return server_error(err, "preferences update")


# --------------------------------------------------------------------------
# Password reset
# --------------------------------------------------------------------------


_GENERIC_RESET = {
    "requested": True,
    "message": (
        "If an account exists for that address, a reset link has been created. "
        "It expires in one hour."
    ),
}


@router.post("/auth/reset")
async def request_reset(request: Request):
    data = await body(request, ResetRequest)
    email = data.email.strip()

    if not is_email(email):
        return ok(dict(_GENERIC_RESET))

    try:
        user = repo.find_user_by_email(email)
        if not user or user.get("provider") != "password":
            return ok(dict(_GENERIC_RESET))

        token, _record = repo.create_password_reset(user["id"], 60)
        origin = request_origin(request)
        link = f"{origin}/reset?token={token}"

        if mail_configured() and send_reset_email(email, link):
            return ok({**_GENERIC_RESET, "delivery": "email"})

        # Either no provider is configured, or delivery failed. Do not claim the
        # message was sent: hand the link back here instead, and say why.
        print(f"[benchroom] password reset link for {email}: {link}")
        return ok(
            {
                **_GENERIC_RESET,
                "delivery": "none",
                "notice": (
                    "No email provider is configured on this deployment, so the "
                    "reset link is shown here instead of being emailed. Configure "
                    "RESEND_API_KEY or SMTP_URL to deliver it by email."
                ),
                "resetLink": link,
            }
        )
    except Exception as err:  # noqa: BLE001
        return server_error(err, "password reset request")


@router.put("/auth/reset")
async def confirm_reset(request: Request):
    data = await body(request, ResetConfirm)

    ok_strength, problems = check_password_strength(data.password)
    if not ok_strength:
        return bad_request(" ".join(problems), {"problems": problems})

    try:
        record = repo.get_password_reset_by_token(data.token)
        if not record:
            return bad_request(
                "That reset link is invalid or has expired. Request a new one."
            )

        updated = repo.update_user(
            record["userId"], {"passwordHash": hash_password(data.password)}
        )
        if not updated:
            return bad_request("That reset link is no longer valid.")

        repo.mark_password_reset_used(record["id"])
        # Any other outstanding tokens and all existing sessions are invalidated.
        repo.delete_password_resets_for_user(record["userId"])
        repo.delete_auth_sessions_for_user(record["userId"])

        return ok({"updated": True})
    except Exception as err:  # noqa: BLE001
        return server_error(err, "password reset confirm")


# --------------------------------------------------------------------------
# Google sign-in
# --------------------------------------------------------------------------


@router.get("/auth/google")
async def google_start(request: Request):
    origin = request_origin(request)
    nxt = safe_internal_path(request.query_params.get("next"), "/dashboard")

    if not is_google_configured():
        return RedirectResponse(f"{origin}/signin?error=google-unconfigured")

    state = sign_state(nxt)
    return RedirectResponse(build_auth_url(origin, state))


@router.get("/auth/google/callback")
async def google_callback(request: Request):
    origin = request_origin(request)
    params = request.query_params

    if not is_google_configured():
        return RedirectResponse(f"{origin}/signin?error=google-unconfigured")

    if params.get("error"):
        return RedirectResponse(f"{origin}/signin?error=google-denied")

    code = params.get("code")
    state = params.get("state")
    if not code or not state:
        return RedirectResponse(f"{origin}/signin?error=google-invalid")

    verified = verify_state(state)
    if not verified:
        # A stale or tampered state means we cannot trust the return target.
        return RedirectResponse(f"{origin}/signin?error=google-state")
    return_to = safe_internal_path(verified.get("returnTo"), "/dashboard")

    try:
        profile = await exchange_code_for_profile(code, origin)

        existing_by_google = repo.find_user_by_google_id(profile["sub"])
        if existing_by_google:
            response = RedirectResponse(f"{origin}{return_to}")
            establish_session(response, existing_by_google["id"], _user_agent(request))
            return response

        existing_by_email = repo.find_user_by_email(profile["email"])
        if existing_by_email:
            # Link the Google identity to the existing account rather than
            # creating a second account for the same address.
            repo.update_user(existing_by_email["id"], {"googleId": profile["sub"]})
            response = RedirectResponse(f"{origin}{return_to}")
            establish_session(response, existing_by_email["id"], _user_agent(request))
            return response

        user = repo.create_user(
            email=profile["email"],
            name=profile["name"],
            provider="google",
            google_id=profile["sub"],
        )
        response = RedirectResponse(f"{origin}{return_to}")
        establish_session(response, user["id"], _user_agent(request))
        return response
    except Exception as err:  # noqa: BLE001
        print(f"[benchroom] google callback failed: {err}")
        return RedirectResponse(f"{origin}/signin?error=google-failed")
