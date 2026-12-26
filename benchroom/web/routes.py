"""Server-rendered pages.

Every browsing surface is rendered here as a Jinja2 template, passing the same
data the equivalent Next.js server component used to fetch. The interactive
parts talk to the JSON API under ``/api`` from the browser.
"""

from __future__ import annotations

from typing import Any, Optional

from fastapi import APIRouter, Request
from fastapi.responses import HTMLResponse, RedirectResponse

from ..ai.demo_engine import demo_opening
from ..auth.google import is_google_configured
from ..auth.sessions import get_current_public_user, get_current_user
from ..data import CASES, get_case
from ..domain import (
    AI_ROLE_LABELS,
    MODE_LABELS,
    ROLE_LABELS,
    SCORING_CRITERIA,
    PRACTICE_ROLES,
    AI_ROLES,
    DIFFICULTIES,
    PRACTICE_MODES,
    safe_internal_path,
)
from ..session.runtime import guest_opening
from ..storage import repo
from .shell import render

router = APIRouter()

SIGNIN_ERRORS = {
    "google-unconfigured": (
        "Google sign-in is not configured on this deployment. "
        "Sign in with your email address instead."
    ),
    "google-denied": "Google sign-in was cancelled before it completed.",
    "google-invalid": "The Google sign-in response was incomplete. Please try again.",
    "google-state": "The Google sign-in request expired. Please try again.",
    "google-failed": (
        "Google sign-in could not be completed. Please try again or use your email."
    ),
}

FEATURED_SLUGS = (
    "kesavananda-bharati-v-state-of-kerala",
    "maneka-gandhi-v-union-of-india",
    "navtej-singh-johar-v-union-of-india",
)
PREVIEW_ROLES = ("presiding-judge", "opposing-counsel", "judicial-bench")


def _redirect(path: str) -> RedirectResponse:
    return RedirectResponse(path, status_code=303)


# --------------------------------------------------------------------------
# Marketing and library
# --------------------------------------------------------------------------


@router.get("/", response_class=HTMLResponse)
def home(request: Request) -> HTMLResponse:
    preview = []
    for slug in FEATURED_SLUGS:
        moot_case = get_case(slug)
        if not moot_case:
            continue
        turns = {
            role: demo_opening(
                moot_case=moot_case,
                user_role="petitioner",
                ai_role=role,
                difficulty="Intermediate",
                hide_judgment=True,
            )["say"]
            for role in PREVIEW_ROLES
        }
        preview.append(
            {
                "slug": slug,
                "shortTitle": moot_case["shortTitle"],
                "citation": moot_case["citation"],
                "turns": turns,
            }
        )

    return render(
        request,
        "pages/home.html",
        preview=preview,
        preview_roles=list(PREVIEW_ROLES),
        facts=[
            {"value": len(CASES), "label": "landmark judgments"},
            {"value": 11, "label": "practice areas"},
            {"value": len(SCORING_CRITERIA), "label": "scoring criteria"},
        ],
    )


@router.get("/cases", response_class=HTMLResponse)
def cases_page(request: Request) -> HTMLResponse:
    return render(request, "pages/cases.html", cases=CASES)


@router.get("/cases/{slug}", response_class=HTMLResponse)
def case_detail(request: Request, slug: str) -> HTMLResponse:
    moot_case = get_case(slug)
    if not moot_case:
        return render(request, "pages/not_found.html", status_code=404)
    user = get_current_public_user(request)
    bookmarked = False
    if user:
        bookmarked = slug in repo.bookmarked_slugs(user["id"])
    return render(
        request,
        "pages/case_detail.html",
        case=moot_case,
        bookmarked=bookmarked,
    )


@router.get("/practice", response_class=HTMLResponse)
def practice_page(request: Request, case: Optional[str] = None) -> HTMLResponse:
    moot_case = get_case(case) if case else None
    user = get_current_public_user(request)

    if not moot_case:
        return render(request, "pages/practice_picker.html", cases=CASES)

    data = {
        "slug": moot_case["slug"],
        "title": moot_case["title"],
        "shortTitle": moot_case["shortTitle"],
        "citation": moot_case["citation"],
        "year": moot_case["year"],
        "court": moot_case["court"],
        "primaryCategory": moot_case["primaryCategory"],
        "difficulty": moot_case["difficulty"],
        "issues": [
            {"id": i["id"], "text": i["text"]} for i in moot_case["issues"]
        ],
        "provisions": [
            {"label": p["label"], "note": p["note"]} for p in moot_case["provisions"]
        ],
        "roles": moot_case["roles"],
        "estimatedMinutes": moot_case["estimatedMinutes"],
        "hideJudgmentByDefault": moot_case["hideJudgmentByDefault"],
        "verified": moot_case["verification"]["status"] == "verified",
    }
    prefs = user["preferences"] if user else {}
    defaults = {
        "difficulty": prefs.get("defaultDifficulty") or moot_case["difficulty"],
        "aiRole": prefs.get("defaultAiRole") or "opposing-counsel",
        "mode": prefs.get("defaultMode") or "text",
        "hideJudgment": prefs.get(
            "hideJudgmentWhilePractising", moot_case["hideJudgmentByDefault"]
        ),
    }
    return render(
        request,
        "pages/practice.html",
        data=data,
        signed_in=bool(user),
        defaults=defaults,
    )


# --------------------------------------------------------------------------
# Results, dashboard, account
# --------------------------------------------------------------------------


@router.get("/results", response_class=HTMLResponse)
def results_page(
    request: Request,
    session: Optional[str] = None,
    guest: Optional[str] = None,
) -> HTMLResponse:
    if guest:
        return render(request, "pages/results_guest.html")

    if not session:
        return render(request, "pages/results_empty.html")

    user = get_current_user(request)
    if not user:
        return _redirect(
            f"/signin?next=%2Fresults%3Fsession%3D{session}"
        )

    moot_session = repo.get_moot_session(session)
    if not moot_session or moot_session.get("userId") != user["id"]:
        return render(request, "pages/results_missing.html")

    scorecard = repo.get_scorecard_by_session(session)
    transcript = repo.list_turns(session)

    if not scorecard:
        return render(
            request,
            "pages/results_unscored.html",
            session=moot_session,
        )

    meta = {
        "slug": moot_session["config"]["caseSlug"],
        "title": moot_session["caseSnapshot"]["title"],
        "shortTitle": moot_session["caseSnapshot"]["title"].split(" v. ")[0]
        or moot_session["caseSnapshot"]["title"],
        "citation": moot_session["caseSnapshot"]["citation"],
    }
    return render(
        request,
        "pages/results.html",
        scorecard=scorecard,
        transcript=transcript,
        signed_in=True,
        meta=meta,
    )


@router.get("/dashboard", response_class=HTMLResponse)
def dashboard_page(request: Request) -> HTMLResponse:
    user = get_current_user(request)
    if not user:
        return _redirect("/signin?next=%2Fdashboard")

    sessions = repo.list_moot_sessions(user["id"])
    scorecards = repo.list_scorecards(user["id"])
    bookmarks = repo.list_bookmarks(user["id"])

    by_session = {s["sessionId"]: s for s in scorecards}

    modelled: list[dict[str, Any]] = []
    for s in sessions:
        scorecard = by_session.get(s["id"])
        pct = None
        if scorecard and scorecard.get("scoredMax", 0) > 0:
            pct = round((scorecard["overall"] / scorecard["scoredMax"]) * 100)
        moot_case = get_case(s["config"]["caseSlug"])
        title = s["caseSnapshot"]["title"]
        modelled.append(
            {
                "id": s["id"],
                "status": s["status"],
                "caseSlug": s["config"]["caseSlug"],
                "caseShortTitle": (
                    moot_case["shortTitle"] if moot_case else title.split(" v. ")[0] or title
                ),
                "citation": s["caseSnapshot"]["citation"],
                "startedAt": s["startedAt"],
                "endedAt": s.get("endedAt"),
                "elapsedSeconds": s["elapsedSeconds"],
                "userRoleLabel": ROLE_LABELS.get(s["config"]["userRole"], s["config"]["userRole"]),
                "aiRoleLabel": AI_ROLE_LABELS.get(s["config"]["aiRole"], s["config"]["aiRole"]),
                "modeLabel": MODE_LABELS.get(s["config"]["mode"], s["config"]["mode"]),
                "coveredIssueCount": len(s["coveredIssueIds"]),
                "totalIssues": len(s["caseSnapshot"]["issues"]),
                "engine": s["engine"],
                "score": (
                    {
                        "overall": scorecard["overall"],
                        "scoredMax": scorecard["scoredMax"],
                        "pct": pct,
                    }
                    if scorecard and pct is not None
                    else None
                ),
            }
        )

    scored = [s for s in modelled if s["score"]]
    avg_pct = (
        round(sum(s["score"]["pct"] for s in scored) / len(scored)) if scored else None
    )
    best_pct = max((s["score"]["pct"] for s in scored), default=None)
    total_seconds = sum(s["elapsedSeconds"] for s in sessions)
    cases_completed = len({s["caseSlug"] for s in scored})

    trend = [
        {"pct": s["score"]["pct"], "label": s["caseShortTitle"]}
        for s in sorted(
            scored, key=lambda s: s.get("endedAt") or s["startedAt"]
        )[-12:]
    ]

    accuracy = []
    for criterion in SCORING_CRITERIA:
        total = 0.0
        count = 0
        for card in scorecards:
            match = next(
                (c for c in card.get("criteria", []) if c["key"] == criterion["key"]),
                None,
            )
            if match and match.get("score") is not None and match.get("max", 0) > 0:
                total += match["score"] / match["max"]
                count += 1
        if count:
            accuracy.append(
                {
                    "key": criterion["key"],
                    "label": criterion["label"],
                    "avg": round((total / count) * 100),
                    "count": count,
                }
            )
    weakest = sorted(accuracy, key=lambda c: c["avg"])[:3]

    bookmarked_cases = [
        get_case(b["caseSlug"])
        for b in bookmarks
        if get_case(b["caseSlug"])
    ]

    return render(
        request,
        "pages/dashboard.html",
        sessions=modelled,
        trend=trend,
        weakest=weakest,
        avg_pct=avg_pct,
        best_pct=best_pct,
        total_seconds=total_seconds,
        cases_completed=cases_completed,
        bookmark_count=len(bookmarks),
        bookmarked_cases=bookmarked_cases,
        first_name=(user["name"].split() or ["there"])[0],
    )


@router.get("/account", response_class=HTMLResponse)
def account_page(request: Request) -> HTMLResponse:
    user = get_current_public_user(request)
    if not user:
        return _redirect("/signin?next=%2Faccount")

    return render(
        request,
        "pages/account.html",
        counts={
            "sessions": len(repo.list_moot_sessions(user["id"])),
            "scorecards": len(repo.list_scorecards(user["id"])),
            "bookmarks": len(repo.list_bookmarks(user["id"])),
        },
    )


# --------------------------------------------------------------------------
# Live 1v1
# --------------------------------------------------------------------------


@router.get("/live", response_class=HTMLResponse)
def live_page(request: Request) -> HTMLResponse:
    return render(request, "pages/live.html")


@router.get("/live/{room_id}", response_class=HTMLResponse)
def live_room(request: Request, room_id: str) -> HTMLResponse:
    return render(request, "pages/live_room.html", room_id=room_id)


# --------------------------------------------------------------------------
# Auth and legal
# --------------------------------------------------------------------------


@router.get("/signin", response_class=HTMLResponse)
def signin_page(
    request: Request, next: Optional[str] = None, error: Optional[str] = None
) -> HTMLResponse:
    target = safe_internal_path(next, "/dashboard")
    if get_current_public_user(request):
        return _redirect(target)
    return render(
        request,
        "pages/signin.html",
        next_path=target,
        next_raw=next or "",
        error=SIGNIN_ERRORS.get(error) if error else None,
        google_configured=is_google_configured(),
    )


@router.get("/signup", response_class=HTMLResponse)
def signup_page(request: Request, next: Optional[str] = None) -> HTMLResponse:
    target = safe_internal_path(next, "/dashboard")
    if get_current_public_user(request):
        return _redirect(target)
    return render(
        request,
        "pages/signup.html",
        next_path=target,
        next_raw=next or "",
        google_configured=is_google_configured(),
    )


@router.get("/reset", response_class=HTMLResponse)
def reset_page(request: Request, token: Optional[str] = None) -> HTMLResponse:
    has_token = bool(token and len(token) > 10)
    return render(
        request,
        "pages/reset.html",
        token=token if has_token else None,
    )


@router.get("/privacy", response_class=HTMLResponse)
def privacy_page(request: Request) -> HTMLResponse:
    return render(request, "pages/privacy.html")


# --------------------------------------------------------------------------
# Courtroom
# --------------------------------------------------------------------------


def _court_case(moot_case: dict[str, Any]) -> dict[str, Any]:
    return {
        "slug": moot_case["slug"],
        "title": moot_case["title"],
        "shortTitle": moot_case["shortTitle"],
        "citation": moot_case["citation"],
        "year": moot_case["year"],
        "court": moot_case["court"],
        "primaryCategory": moot_case["primaryCategory"],
        "difficulty": moot_case["difficulty"],
        "issues": [{"id": i["id"], "text": i["text"]} for i in moot_case["issues"]],
        "provisions": [
            {"label": p["label"], "note": p["note"]} for p in moot_case["provisions"]
        ],
        "materialFacts": moot_case["materialFacts"],
        "verified": moot_case["verification"]["status"] == "verified",
    }


@router.get("/courtroom", response_class=HTMLResponse)
async def courtroom_page(request: Request) -> HTMLResponse:
    params = request.query_params
    session_id = params.get("session")

    if session_id:
        user = get_current_user(request)
        if not user:
            return _redirect(f"/signin?next=%2Fcourtroom%3Fsession%3D{session_id}")

        moot_session = repo.get_moot_session(session_id)
        if not moot_session or moot_session.get("userId") != user["id"]:
            return render(request, "pages/courtroom_problem.html", problem="missing_session")

        moot_case = get_case(moot_session["config"]["caseSlug"])
        if not moot_case:
            return render(request, "pages/courtroom_problem.html", problem="missing_case")

        turns = repo.list_turns(session_id)
        return render(
            request,
            "pages/courtroom.html",
            variant="persisted",
            session_id=session_id,
            config=moot_session["config"],
            case_data=_court_case(moot_case),
            initial_turns=turns,
            initial_covered=moot_session["coveredIssueIds"],
            notice=None,
            signed_in=True,
        )

    slug = params.get("case")
    moot_case = get_case(slug) if slug else None
    if not moot_case:
        return render(request, "pages/courtroom_problem.html", problem="no_case")

    user_role = params.get("role")
    if user_role not in PRACTICE_ROLES or user_role not in moot_case["roles"]:
        if params.get("role") is not None:
            return render(request, "pages/courtroom_problem.html", problem="bad_role")
        user_role = moot_case["roles"][0]

    ai_role = params.get("ai")
    if ai_role not in AI_ROLES:
        ai_role = "opposing-counsel"

    difficulty = params.get("difficulty")
    if difficulty not in DIFFICULTIES:
        difficulty = moot_case["difficulty"]

    mode = params.get("mode")
    if mode not in PRACTICE_MODES:
        mode = "text"

    raw_duration = params.get("duration")
    duration_minutes = 10
    if raw_duration is not None:
        try:
            parsed = int(raw_duration)
            duration_minutes = parsed if parsed in (5, 10, 15, 30, 0) else 10
        except ValueError:
            duration_minutes = 10

    if params.get("hide") is not None:
        hide_judgment = params.get("hide") == "1"
    else:
        hide_judgment = moot_case["hideJudgmentByDefault"]

    camera_enabled = mode == "voice-camera" and params.get("camera") == "1"

    config = {
        "caseSlug": moot_case["slug"],
        "userRole": user_role,
        "aiRole": ai_role,
        "difficulty": difficulty,
        "mode": mode,
        "durationMinutes": duration_minutes,
        "hideJudgment": hide_judgment,
        "cameraEnabled": camera_enabled,
        "recordingConsent": False,
    }

    opening = await guest_opening(config)

    return render(
        request,
        "pages/courtroom.html",
        variant="guest",
        session_id=None,
        config=config,
        case_data=_court_case(moot_case),
        initial_turns=[opening["turn"]],
        initial_covered=[],
        notice=opening["notice"],
        signed_in=False,
    )
