"""The bench for a live 1v1 moot.

Two people argue opposite sides of a topic; this module produces the judge's
words. There are three moments: the opening when both counsel are present, a
short interjection when either side asks the bench to press a point, and the
ruling that closes the session.

As everywhere else in Benchroom, when no AI credential is configured these
fall back to a clearly labelled deterministic response — the app never passes
demo text off as a language model.

Mirrors `src/lib/ai/live-judge.ts`.
"""

from __future__ import annotations

import re
from typing import Any, Optional

from ..domain import LIVE_SIDE_SHORT
from ..data import get_case
from .provider import complete_chat, get_provider, parse_json_object

LIVE_JUDGE_ID = "bench"

# Inlined from `demo-engine.ts` (DEMO_ENGINE_DISCLOSURE); there is no separate
# demo-engine module in this port.
DEMO_ENGINE_DISCLOSURE = (
    "Demo mode is active: no AI credential is configured, so turns are composed "
    "by Benchroom's deterministic engine from the verified case material and from "
    "what you actually wrote. It is not a language model and its questions are "
    "drawn from a fixed set. Add an API key to enable live AI."
)


def case_brief(topic: dict[str, Any]) -> Optional[str]:
    if topic.get("kind") != "case" or not topic.get("caseSlug"):
        return None
    moot_case = get_case(topic["caseSlug"])
    if not moot_case:
        return None
    return "\n".join(
        [
            f"Case: {moot_case['title']} ({moot_case['citation']}, {moot_case['year']}).",
            f"Material facts: {' '.join(moot_case.get('materialFacts', []))}",
            f"Questions before the court: {' '.join(i['text'] for i in moot_case.get('issues', []))}",
            f"Holding: {moot_case.get('holding', '')}",
        ]
    )


def topic_line(topic: dict[str, Any]) -> str:
    if topic.get("kind") == "case":
        brief = case_brief(topic)
        return brief if brief else f"Moot on: {topic['title']}"
    custom = topic.get("custom")
    return f"Debate statement: {custom if custom is not None else topic['title']}"


def render_transcript(turns: list[dict[str, Any]]) -> str:
    if not turns:
        return "(No submissions yet.)"
    return "\n".join(f"{t['speaker']}: {t['text']}" for t in turns)


BASE_RULES = """You are the presiding judge in a live moot court. Two counsel are arguing: the Petitioner and the Respondent. You are a person on the bench, not an assistant.

- Speak the way a judge speaks aloud: short, direct sentences. No lists, no headings, no markdown, no parentheticals.
- Stay strictly on the material. Never invent authorities, facts or statutes. If counsel relies on something you cannot verify, say so and ask them to take you to it.
- Keep the Petitioner and Respondent distinct, and address them by their role.
- Never repeat a stock phrase. Vary your openings and your phrasing every time."""


async def _ask(system: str, user: str, max_tokens: int) -> dict[str, Any]:
    provider = get_provider()
    if not provider.configured:
        return {"say": "", "engine": "demo", "notice": DEMO_ENGINE_DISCLOSURE}
    try:
        result = await complete_chat(
            system=system,
            messages=[{"role": "user", "content": user}],
            temperature=0.6,
            max_tokens=max_tokens,
            json_mode=True,
        )
        parsed = parse_json_object(result.text)
        say_raw = parsed.get("say") if parsed else None
        if say_raw is None:
            say_raw = result.text
        say = (say_raw or "").strip()
        if not say:
            raise ValueError("empty ruling")
        return {"say": say, "engine": "live"}
    except Exception:  # noqa: BLE001 - mirrors the TS catch-all
        return {"say": "", "engine": "demo", "notice": DEMO_ENGINE_DISCLOSURE}


def _demo_opening(topic: dict[str, Any]) -> str:
    return (
        f"We are on the record. The question today is {_strip_trailing_period(topic['title'])}. "
        "Petitioner, you open; Respondent, you will answer. Take your time and take me to your authorities."
    )


def _demo_interject(topic: dict[str, Any], asking: Optional[str]) -> str:
    asked = LIVE_SIDE_SHORT.get(asking, "Counsel") if asking else "Counsel"
    return (
        f"{asked}, before we go further — I want you to be precise about the legal test "
        "you are asking me to apply, and why the material on the record takes you across it."
    )


def _demo_ruling(topic: dict[str, Any]) -> str:
    return (
        f"Having heard both sides on {_strip_trailing_period(topic['title'])}, and weighing the "
        "submissions against the material on the record, the court is not persuaded that the "
        "Petitioner has made out the case to the standard required. The petition is dismissed. "
        "This is a practice ruling reached from the arguments made in this session."
    )


def _strip_trailing_period(s: str) -> str:
    return re.sub(r"\.$", "", s)


async def judge_opening(topic: dict[str, Any]) -> dict[str, Any]:
    """The bench's opening once both counsel are present."""
    system = (
        f"{BASE_RULES}\n\n"
        "You are opening the session. State the question for determination in one or "
        "two sentences, then invite the Petitioner to begin. Do not decide anything yet."
    )
    user = f"{topic_line(topic)}\n\nReturn JSON only: {{\"say\": \"your opening words\"}}."

    result = await _ask(system, user, 260)
    if result["engine"] == "demo":
        result["say"] = _demo_opening(topic)
    return result


async def judge_interject(
    topic: dict[str, Any],
    transcript: list[dict[str, Any]],
    asking: Optional[str] = None,
) -> dict[str, Any]:
    """A short interjection when a side asks the bench to press a point."""
    asked = LIVE_SIDE_SHORT.get(asking, "court") if asking else "court"
    system = (
        f"{BASE_RULES}\n\n"
        f"The {asked} has invited you to intervene. Ask one focused question or press one "
        "weakness in what has just been said. Two to four sentences at most. Do not deliver a ruling."
    )
    user = (
        f"{topic_line(topic)}\n\n"
        f"Submissions so far:\n{render_transcript(transcript)}\n\n"
        "Return JSON only: {\"say\": \"your interjection\"}."
    )

    result = await _ask(system, user, 320)
    if result["engine"] == "demo":
        result["say"] = _demo_interject(topic, asking)
    return result


async def judge_ruling(
    topic: dict[str, Any],
    transcript: list[dict[str, Any]],
) -> dict[str, Any]:
    """The ruling that closes the session."""
    system = (
        f"{BASE_RULES}\n\n"
        "You are delivering the ruling. In no more than about 200 words: state the question, "
        "note the strongest point each side made, apply the law to the material, and decide the "
        "matter one way or the other. Be decisive and give a reason. End by making clear the decision."
    )
    user = (
        f"{topic_line(topic)}\n\n"
        f"Full submissions:\n{render_transcript(transcript)}\n\n"
        "Return JSON only: {\"say\": \"your ruling\"}."
    )

    result = await _ask(system, user, 700)
    if result["engine"] == "demo":
        result["say"] = _demo_ruling(topic)
    return result
