"""Conversation orchestration.

One entry point per turn, two possible engines behind it. The live engine
sends the retrieved corpus to the configured model; the demo engine composes
a turn deterministically. Both return the same shape, and both are labelled
so the interface can never present demo output as a live model response.

Citations attached to a turn are always taken from the retrieved material —
never from the model's own prose — so a turn can only cite what Benchroom
actually holds.

Mirrors `src/lib/ai/orchestrate.ts`.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Optional

from ..domain import AI_ROLE_LABELS
from ..legal.retrieval import HIDDEN_KINDS, blind_chunks, retrieve
from .demo_engine import (
    DEMO_ENGINE_DISCLOSURE,
    coverage_for,
    demo_opening,
    demo_turn,
)
from .prompts import (
    build_courtroom_system_prompt,
    build_opening_instruction,
    build_transcript_messages,
)
from .provider import ProviderError, complete_chat, get_provider, parse_json_object

__all__ = [
    "TurnConfig",
    "EngineResult",
    "run_opening",
    "run_turn",
    "speaker_for",
    "DEMO_ENGINE_DISCLOSURE",
]


@dataclass
class TurnConfig:
    user_role: str
    ai_role: str
    difficulty: str
    hide_judgment: bool
    duration_minutes: int = 0


@dataclass
class EngineResult:
    say: str
    uncertainty: Optional[str]
    questions_asked: list[str]
    citations: list[dict[str, str]]
    covered_issue_ids: list[str]
    engine: str
    engine_label: str
    # Set when the live engine was attempted and the demo engine took over.
    notice: Optional[str] = None


def _citations_from(chunks: list[dict[str, Any]], limit: int = 2) -> list[dict[str, str]]:
    """Citations are restricted to retrieved, non-derived chunks."""
    seen: set[str] = set()
    out: list[dict[str, str]] = []
    for chunk in chunks:
        if chunk.get("derived"):
            continue
        sources = chunk.get("sources") or []
        url = sources[0] if sources else None
        if not url or (url + chunk["label"]) in seen:
            continue
        seen.add(url + chunk["label"])
        out.append({"label": f"{chunk['caseTitle']} — {chunk['label']}", "url": url})
        if len(out) >= limit:
            break
    return out


def _context_for(moot_case: dict[str, Any], query: str, hide_judgment: bool) -> list[dict[str, Any]]:
    scoped = retrieve(query, case_slug=moot_case["slug"], limit=10)
    pool = (
        scoped
        if scoped
        else (
            blind_chunks(moot_case["slug"])
            if hide_judgment
            else retrieve(query, case_slug=moot_case["slug"], include_derived=True, limit=10)
        )
    )
    filtered = (
        [c for c in pool if c["kind"] not in HIDDEN_KINDS] if hide_judgment else pool
    )
    # If retrieval came up empty (a very short turn), fall back to the case's own
    # facts and issues so the model is never left without grounded material.
    if filtered:
        return filtered[:8]
    fallback = (
        blind_chunks(moot_case["slug"])
        if hide_judgment
        else retrieve("material facts issues", case_slug=moot_case["slug"], limit=8)
    )
    return [c for c in fallback if not hide_judgment or c["kind"] not in HIDDEN_KINDS]


class _SpeakerPair(dict):
    """A dict that also exposes its keys as attributes.

    `speaker_for` mirrors the TypeScript object literal; attribute access keeps
    parity with the property reads performed by the session runtime.
    """

    def __getattr__(self, name: str) -> Any:
        try:
            return self[name]
        except KeyError:
            raise AttributeError(name)


def speaker_for(ai_role: str) -> dict[str, str]:
    return _SpeakerPair(speaker=ai_role, label=AI_ROLE_LABELS[ai_role])


async def run_opening(*, moot_case: dict[str, Any], config: TurnConfig) -> EngineResult:
    """The opening turn, produced before the practitioner has said anything."""
    provider = get_provider()

    def demo() -> dict[str, Any]:
        return demo_opening(
            moot_case=moot_case,
            user_role=config.user_role,
            ai_role=config.ai_role,
            difficulty=config.difficulty,
            hide_judgment=config.hide_judgment,
        )

    if not provider.configured:
        out = demo()
        return EngineResult(
            say=out["say"],
            uncertainty=out["uncertainty"],
            questions_asked=out["questions_asked"],
            citations=_citations_from(
                _context_for(moot_case, "material facts issues parties", config.hide_judgment), 2
            ),
            covered_issue_ids=out["covered_issue_ids"],
            engine="demo",
            engine_label=f"{provider.label} · deterministic engine",
        )

    context = _context_for(moot_case, "material facts issues parties", config.hide_judgment)
    system = build_courtroom_system_prompt(
        moot_case=moot_case,
        user_role=config.user_role,
        ai_role=config.ai_role,
        difficulty=config.difficulty,
        context=context,
        hide_judgment=config.hide_judgment,
    )

    try:
        result = await complete_chat(
            system=system,
            messages=[
                {
                    "role": "user",
                    "content": build_opening_instruction(
                        moot_case=moot_case,
                        user_role=config.user_role,
                        ai_role=config.ai_role,
                        duration_minutes=config.duration_minutes,
                    ),
                }
            ],
            temperature=0.6,
            max_tokens=500,
            json_mode=True,
        )
        parsed = parse_json_object(result.text)
        say = parsed.get("say") if parsed else None
        say = say.strip() if isinstance(say, str) else None
        if not say:
            raise ProviderError("The model returned an unusable opening turn.", 502)

        return EngineResult(
            say=say,
            uncertainty=_optional_trim(parsed.get("uncertainty") if parsed else None),
            questions_asked=_string_list(parsed.get("questionsAsked") if parsed else None),
            citations=_citations_from(context, 2),
            covered_issue_ids=[],
            engine="live",
            engine_label=f"{provider.label} · {provider.model}",
        )
    except Exception as err:  # noqa: BLE001  (mirrors the catch-all in the original)
        out = demo()
        return EngineResult(
            say=out["say"],
            uncertainty=out["uncertainty"],
            questions_asked=out["questions_asked"],
            citations=_citations_from(context, 2),
            covered_issue_ids=out["covered_issue_ids"],
            engine="demo",
            engine_label=f"{provider.label} unavailable · deterministic engine",
            notice=_describe_failure(err),
        )


async def run_turn(
    *,
    moot_case: dict[str, Any],
    config: TurnConfig,
    history: list[Any],
    user_text: str,
    covered_issue_ids: list[str],
) -> EngineResult:
    """A single exchange: the practitioner's turn produces the engine's answer."""
    provider = get_provider()

    covered_now = coverage_for(moot_case, user_text)
    merged_covered = list(dict.fromkeys([*covered_issue_ids, *covered_now]))

    def demo() -> dict[str, Any]:
        return demo_turn(
            moot_case=moot_case,
            user_role=config.user_role,
            ai_role=config.ai_role,
            difficulty=config.difficulty,
            hide_judgment=config.hide_judgment,
            history=history,
            user_text=user_text,
            covered_issue_ids=covered_issue_ids,
        )

    context = _context_for(moot_case, user_text, config.hide_judgment)

    if not provider.configured:
        out = demo()
        return EngineResult(
            say=out["say"],
            uncertainty=out["uncertainty"],
            questions_asked=out["questions_asked"],
            citations=_citations_from(context, 2),
            covered_issue_ids=merged_covered,
            engine="demo",
            engine_label=f"{provider.label} · deterministic engine",
        )

    system = build_courtroom_system_prompt(
        moot_case=moot_case,
        user_role=config.user_role,
        ai_role=config.ai_role,
        difficulty=config.difficulty,
        context=context,
        hide_judgment=config.hide_judgment,
    )

    try:
        result = await complete_chat(
            system=system,
            messages=[
                *build_transcript_messages(history),
                {"role": "user", "content": user_text},
            ],
            temperature=0.6,
            max_tokens=600,
            json_mode=True,
        )
        parsed = parse_json_object(result.text)
        say = parsed.get("say") if parsed else None
        say = say.strip() if isinstance(say, str) else None
        if not say:
            raise ProviderError("The model returned an unusable turn.", 502)

        return EngineResult(
            say=say,
            uncertainty=_optional_trim(parsed.get("uncertainty") if parsed else None),
            questions_asked=_string_list(parsed.get("questionsAsked") if parsed else None),
            citations=_citations_from(context, 3),
            covered_issue_ids=merged_covered,
            engine="live",
            engine_label=f"{provider.label} · {provider.model}",
        )
    except Exception as err:  # noqa: BLE001  (mirrors the catch-all in the original)
        out = demo()
        return EngineResult(
            say=out["say"],
            uncertainty=out["uncertainty"],
            questions_asked=out["questions_asked"],
            citations=_citations_from(context, 2),
            covered_issue_ids=merged_covered,
            engine="demo",
            engine_label=f"{provider.label} unavailable · deterministic engine",
            notice=_describe_failure(err),
        )


def _optional_trim(value: Any) -> Optional[str]:
    if isinstance(value, str):
        return value.strip() or None
    return None


def _string_list(value: Any) -> list[str]:
    if not isinstance(value, list):
        return []
    return [q for q in value if isinstance(q, str)]


def _describe_failure(err: BaseException) -> str:
    if isinstance(err, ProviderError):
        return (
            f"The live AI service could not complete this turn ({err}). Benchroom's "
            "deterministic engine answered instead, and this turn is labelled as demo output."
        )
    return (
        "The live AI service could not complete this turn, so Benchroom's deterministic "
        "engine answered instead. This turn is labelled as demo output."
    )
