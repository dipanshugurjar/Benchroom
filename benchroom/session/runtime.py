"""Session runtime.

A faithful port of ``src/lib/session/runtime.ts``.

Shared by the persisted (signed-in) path and the stateless (guest) path so the
courtroom behaves identically either way. Persisted sessions are the source of
truth for their own transcript; guest sessions carry their history in the
request and are never written to storage.
"""

from __future__ import annotations

from typing import Any

from ..ai.evaluate import evaluate_session
from ..ai.orchestrate import TurnConfig, run_opening, run_turn, speaker_for
from ..ai.provider import describe_provider, get_provider
from ..data import require_case
from ..domain import MODE_LABELS, now_iso
from ..storage import repo


def case_snapshot_from(moot_case: dict[str, Any]) -> dict[str, Any]:
    return {
        "title": moot_case["title"],
        "citation": moot_case["citation"],
        "year": moot_case["year"],
        "issues": [{"id": i["id"], "text": i["text"]} for i in moot_case["issues"]],
        "verificationStatus": moot_case["verification"]["status"],
    }


def as_turn_config(config: dict[str, Any]) -> TurnConfig:
    return TurnConfig(
        user_role=config["userRole"],
        ai_role=config["aiRole"],
        difficulty=config["difficulty"],
        hide_judgment=config["hideJudgment"],
        duration_minutes=config.get("durationMinutes", 0),
    )


def _voice_mode(mode: str) -> str:
    return "voice" if "voice" in MODE_LABELS[mode].lower() else "text"


def _turn_omit(
    *,
    session_id: str,
    index: int,
    role: str,
    speaker: str,
    speaker_label: str,
    text: str,
    mode: str,
    citations: list[dict[str, Any]] | None = None,
    uncertainty: str | None = None,
) -> dict[str, Any]:
    return {
        "sessionId": session_id,
        "index": index,
        "role": role,
        "speaker": speaker,
        "speakerLabel": speaker_label,
        "text": text,
        "mode": mode,
        "citations": citations if citations is not None else [],
        "uncertainty": uncertainty,
    }


# --------------------------------------------------------------------------
# Persisted sessions
# --------------------------------------------------------------------------


async def start_session(user_id: str, config: dict[str, Any]) -> dict[str, Any]:
    moot_case = require_case(config["caseSlug"])
    provider = describe_provider()

    session = repo.create_moot_session(
        {
            "userId": user_id,
            "config": config,
            "caseSnapshot": case_snapshot_from(moot_case),
            "status": "active",
            "engine": provider.engine,
            "providerLabel": (
                f"{provider.label} · {provider.model}"
                if provider.engine == "live"
                else provider.label
            ),
            "startedAt": now_iso(),
            "elapsedSeconds": 0,
            "coveredIssueIds": [],
            "notes": "",
        }
    )

    opening = await run_opening(moot_case=moot_case, config=as_turn_config(config))
    ai = speaker_for(config["aiRole"])

    turn = repo.append_turn(
        _turn_omit(
            session_id=session["id"],
            index=0,
            role="assistant",
            speaker=ai.speaker,
            speaker_label=ai.label,
            text=opening.say,
            mode="system",
            citations=opening.citations,
            uncertainty=opening.uncertainty,
        )
    )

    notice = opening.notice
    updated = repo.update_moot_session(session["id"], {"engine": opening.engine})

    return {"session": updated or session, "turns": [turn], "notice": notice}


async def advance_session(
    user_id: str, session_id: str, user_text: str, mode: str
) -> dict[str, Any] | None:
    session = repo.get_moot_session(session_id)
    if not session or session.get("userId") != user_id:
        return None

    moot_case = require_case(session["config"]["caseSlug"])
    history = repo.list_turns(session_id)

    user_turn = repo.append_turn(
        _turn_omit(
            session_id=session_id,
            index=len(history),
            role="user",
            speaker="user",
            speaker_label="You",
            text=user_text,
            mode=mode,
        )
    )

    result = await run_turn(
        moot_case=moot_case,
        config=as_turn_config(session["config"]),
        history=[*history, user_turn],
        user_text=user_text,
        covered_issue_ids=session["coveredIssueIds"],
    )

    ai = speaker_for(session["config"]["aiRole"])
    ai_turn = repo.append_turn(
        _turn_omit(
            session_id=session_id,
            index=len(history) + 1,
            role="assistant",
            speaker=ai.speaker,
            speaker_label=ai.label,
            text=result.say,
            mode=_voice_mode(session["config"]["mode"]),
            citations=result.citations,
            uncertainty=result.uncertainty,
        )
    )

    repo.update_moot_session(
        session_id,
        {
            "coveredIssueIds": result.covered_issue_ids,
            "engine": result.engine,
        },
    )

    return {
        "userTurn": user_turn,
        "aiTurn": ai_turn,
        "coveredIssueIds": result.covered_issue_ids,
        "notice": result.notice,
    }


async def finish_session(
    user_id: str, session_id: str, patch: dict[str, Any]
) -> dict[str, Any] | None:
    existing = repo.get_moot_session(session_id)
    if not existing or existing.get("userId") != user_id:
        return None

    notes = patch.get("notes")
    if notes is None:
        notes = existing.get("notes", "")
    presentation = patch.get("presentation")
    if presentation is None:
        presentation = existing.get("presentation")

    session = repo.update_moot_session(
        session_id,
        {
            "elapsedSeconds": patch["elapsedSeconds"],
            "notes": notes,
            "presentation": presentation,
            "status": "completed",
            "endedAt": now_iso(),
        },
    )

    transcript = repo.list_turns(session_id)
    scorecard = await evaluate_session(session=session, transcript=transcript)

    repo.save_scorecard({**scorecard, "userId": user_id})

    return {"scorecard": scorecard, "session": session}


# --------------------------------------------------------------------------
# Guest (stateless) sessions
# --------------------------------------------------------------------------


async def guest_opening(config: dict[str, Any]) -> dict[str, Any]:
    moot_case = require_case(config["caseSlug"])
    result = await run_opening(moot_case=moot_case, config=as_turn_config(config))
    ai = speaker_for(config["aiRole"])
    turn = {
        "id": "guest-opening",
        "sessionId": "guest",
        "index": 0,
        "role": "assistant",
        "speaker": ai.speaker,
        "speakerLabel": ai.label,
        "text": result.say,
        "createdAt": now_iso(),
        "mode": "system",
        "citations": result.citations,
        "uncertainty": result.uncertainty,
    }
    return {"turn": turn, "notice": result.notice, "engine": result.engine}


async def guest_turn(
    *,
    config: dict[str, Any],
    history: list[dict[str, Any]],
    covered_issue_ids: list[str],
    user_text: str,
) -> dict[str, Any]:
    moot_case = require_case(config["caseSlug"])
    result = await run_turn(
        moot_case=moot_case,
        config=as_turn_config(config),
        history=history,
        user_text=user_text,
        covered_issue_ids=covered_issue_ids,
    )

    now = now_iso()
    ai = speaker_for(config["aiRole"])

    user_turn = {
        "id": f"guest-user-{len(history)}",
        "sessionId": "guest",
        "index": len(history),
        "role": "user",
        "speaker": "user",
        "speakerLabel": "You",
        "text": user_text,
        "createdAt": now,
        "mode": _voice_mode(config["mode"]),
        "citations": [],
    }

    ai_turn = {
        "id": f"guest-ai-{len(history) + 1}",
        "sessionId": "guest",
        "index": len(history) + 1,
        "role": "assistant",
        "speaker": ai.speaker,
        "speakerLabel": ai.label,
        "text": result.say,
        "createdAt": now,
        "mode": "text",
        "citations": result.citations,
        "uncertainty": result.uncertainty,
    }

    return {
        "userTurn": user_turn,
        "aiTurn": ai_turn,
        "coveredIssueIds": result.covered_issue_ids,
        "notice": result.notice,
    }


async def guest_evaluate(input: dict[str, Any]) -> dict[str, Any]:
    config = input["config"]
    moot_case = require_case(config["caseSlug"])
    provider = describe_provider()
    now = now_iso()

    synthetic = {
        "id": "guest",
        "userId": "guest",
        "config": {
            "caseSlug": config["caseSlug"],
            "userRole": config["userRole"],
            "aiRole": config["aiRole"],
            "difficulty": config["difficulty"],
            "mode": config["mode"],
            "durationMinutes": config["durationMinutes"],
            "hideJudgment": config["hideJudgment"],
            "cameraEnabled": config["mode"] == "voice-camera",
            "recordingConsent": False,
        },
        "caseSnapshot": case_snapshot_from(moot_case),
        "status": "completed",
        "engine": provider.engine,
        "providerLabel": provider.label,
        "startedAt": now,
        "endedAt": now,
        "elapsedSeconds": input["elapsedSeconds"],
        "coveredIssueIds": [],
        "notes": input.get("notes") or "",
        "presentation": input.get("presentation"),
        "createdAt": now,
        "updatedAt": now,
    }

    return await evaluate_session(session=synthetic, transcript=input["transcript"])


def current_engine() -> Any:
    return get_provider()
