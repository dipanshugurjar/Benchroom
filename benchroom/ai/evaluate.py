"""Performance evaluation.

Two paths, one contract:
 - Live: the configured model scores the criteria, and every piece of evidence
   it returns is checked against the transcript. Quotes that cannot be found
   are discarded, and a criterion left without verifiable evidence is marked
   unavailable rather than scored.
 - Demo: a transparent rubric computed from measurable properties of the
   transcript (provisions cited, reasoning connectives, factual anchoring,
   responses to challenges, signposting).

In both paths the overall score is the sum of the criteria that could be
assessed, and the scorecard states explicitly which were not.

Mirrors `src/lib/ai/evaluate.ts`. The demo-engine helpers it relied on
(`extract_provision_citations`, `case_provision_keys`, `coverage_for`) are
reproduced here because the port has no separate demo-engine module.
"""

from __future__ import annotations

import math
import re
import sys
from typing import Any, Callable

from ..domain import SCORECARD_DISCLAIMER, SCORING_CRITERIA, clamp
from ..data import get_case
from .provider import complete_chat, get_provider, parse_json_object
from .prompts import build_evaluation_system_prompt, build_evaluation_user_prompt

# ------------------------------------------------------------------ #
# Shared helpers                                                      #
# ------------------------------------------------------------------ #


def user_turns(transcript: list[dict[str, Any]]) -> list[dict[str, Any]]:
    return [t for t in transcript if t.get("role") == "user"]


def assistant_turns(transcript: list[dict[str, Any]]) -> list[dict[str, Any]]:
    return [t for t in transcript if t.get("role") == "assistant"]


def normalise(s: str) -> str:
    return re.sub(r"\s+", " ", s.lower()).strip()


def sentences(text: str) -> list[str]:
    return [s.strip() for s in re.split(r"(?<=[.!?])\s+", text) if s.strip()]


def words(text: str) -> list[str]:
    return [w for w in re.split(r"\s+", text) if w]


def quote_of(turn: dict[str, Any], limit: int = 220) -> str:
    clean = re.sub(r"\s+", " ", turn["text"]).strip()
    return clean if len(clean) <= limit else clean[: limit - 1] + "…"


# JavaScript `Math.round`: rounds half towards +Infinity.
def _js_round(value: float) -> int:
    return math.floor(value + 0.5)


def format_transcript(transcript: list[dict[str, Any]]) -> str:
    """Render the transcript for the evaluation prompt: `T{index} [label] text`."""
    return "\n\n".join(
        f"T{t['index']} [{t['speakerLabel']}] {t['text']}" for t in transcript
    )


REBUTTAL_MARKERS = [
    "however", "but ", "with respect", "that does not", "i differ", "distinguish",
    "to that i say", "on the contrary", "that is not correct", "i must differ",
    "my answer is", "the answer is",
]

COURTESY_MARKERS = [
    "my lord", "my lady", "your lordship", "your honour", "respectfully",
    "if the court pleases", "may it please", "with respect", "the court",
]

SIGNPOST_MARKERS = [
    "first", "firstly", "second", "secondly", "third", "thirdly", "finally",
    "in conclusion", "to conclude", "my submissions are", "to summarise",
    "in the alternative", "i will address", "let me address", "turning to",
]

REASONING_MARKERS = [
    "because", "therefore", "since", "as such", "inasmuch", "it follows",
    "consequently", "for the reason", "on the ground", "in so far as", "the reason being",
]

TEST_MARKERS = [
    "test", "standard", "threshold", "proportional", "reasonable restriction",
    "arbitrary", "manifest", "burden", "satisfied that", "the court must ask",
]

CONCLUSION_MARKERS = [
    "in conclusion", "to conclude", "for these reasons", "i therefore pray",
    "i pray", "in the premises", "accordingly", "for the aforesaid reasons",
]

FILLERS = ["um", "uh", "erm", "like", "you know", "basically", "actually", "sort of", "kind of"]


def count_markers(container: str, markers: list[str]) -> int:
    t = container.lower()
    n = 0
    for m in markers:
        idx = t.find(m)
        while idx != -1:
            n += 1
            idx = t.find(m, idx + len(m))
    return n


def contains_marker(container: str, markers: list[str]) -> bool:
    t = container.lower()
    return any(m in t for m in markers)


def material_fact_keywords(moot_case: dict[str, Any]) -> list[dict[str, Any]]:
    out = []
    for fact in moot_case.get("materialFacts", []):
        ws = [w for w in normalise(fact).split(" ") if len(w) > 5][:10]
        out.append({"fact": fact, "words": ws})
    return out


def facts_referenced(moot_case: dict[str, Any], text: str) -> int:
    t = normalise(text)
    hits = 0
    for entry in material_fact_keywords(moot_case):
        if any(w in t for w in entry["words"]):
            hits += 1
    return hits


def shared_terms(a: str, b: str) -> int:
    aw = {w for w in normalise(a).split(" ") if len(w) > 5}
    bw = {w for w in normalise(b).split(" ") if len(w) > 5}
    return sum(1 for w in aw if w in bw)


# ------------------------------------------------------------------ #
# Demo-engine helpers (ported from `src/lib/ai/demo-engine.ts`)       #
# ------------------------------------------------------------------ #

_STOP = {
    "the", "a", "an", "and", "or", "of", "to", "in", "is", "are", "was", "were",
    "be", "been", "that", "this", "it", "its", "as", "at", "by", "for", "from",
    "with", "on", "not", "no", "but", "if", "then", "than", "so", "such", "which",
    "who", "whom", "whose", "what", "when", "where", "how", "any", "all", "may",
    "can", "will", "would", "should", "shall", "must", "have", "has", "had",
    "there", "their", "they", "them", "his", "her", "our", "your", "my", "i",
}


def _de_normalise(s: str) -> str:
    return re.sub(r"[^a-z0-9]+", " ", s.lower()).strip()


def _keywords(s: str) -> list[str]:
    return [w for w in _de_normalise(s).split(" ") if len(w) > 3 and w not in _STOP]


_ARTICLE_CITE_RE = re.compile(r"\barticle\s+(\d{1,3}[a-z]?)\b", re.IGNORECASE)
_SECTION_CITE_RE = re.compile(r"\bsections?\s+(\d{1,3}[a-z]?(?:\s*\(\s*\d+\s*\))?)", re.IGNORECASE)


def extract_provision_citations(text: str) -> list[str]:
    """Extracts Article and Section references from free text."""
    found: dict[str, None] = {}
    for m in _ARTICLE_CITE_RE.finditer(text):
        found[f"Article {m.group(1)}"] = None
    for m in _SECTION_CITE_RE.finditer(text):
        found["Section " + re.sub(r"\s+", "", m.group(1))] = None
    return list(found)


_ARTICLE_KEY_RE = re.compile(r"\barticles?\s+([0-9]{1,3}[a-z]?)(?:\s*\(\s*\d+\s*\))?", re.IGNORECASE)
_SECTION_KEY_RE = re.compile(r"\bsections?\s+([0-9]{1,3}[a-z]?(?:\s*\(\s*\d+\s*\))?)", re.IGNORECASE)


def _provision_keys(label: str) -> list[str]:
    out: dict[str, None] = {}
    for m in _ARTICLE_KEY_RE.finditer(label):
        out[f"Article {m.group(1)}"] = None
    for m in _SECTION_KEY_RE.finditer(label):
        out["Section " + re.sub(r"\s+", "", m.group(1))] = None
    return list(out)


def case_provision_keys(moot_case: dict[str, Any]) -> set[str]:
    keys: set[str] = set()
    for p in moot_case.get("provisions", []):
        keys.update(_provision_keys(p["label"]))
    for issue in moot_case.get("issues", []):
        for p in issue.get("provisions", []):
            keys.update(_provision_keys(p))
    return keys


def _issue_keyword_sets(moot_case: dict[str, Any]) -> list[tuple[str, set[str]]]:
    out: list[tuple[str, set[str]]] = []
    for issue in moot_case.get("issues", []):
        ws: set[str] = set(_keywords(issue["text"]))
        for p in issue.get("provisions", []):
            ws.update(_keywords(p))
        out.append((issue["id"], ws))
    return out


def coverage_for(moot_case: dict[str, Any], text: str) -> list[str]:
    user_words = set(_keywords(text))
    hits: list[str] = []
    for issue_id, ws in _issue_keyword_sets(moot_case):
        if not ws:
            continue
        overlap = sum(1 for w in user_words if w in ws)
        # Two substantive terms on the correct issue is enough to count as engaged.
        if overlap >= 2:
            hits.append(issue_id)
    return hits


# ------------------------------------------------------------------ #
# Case lookup                                                         #
# ------------------------------------------------------------------ #


def _case_for(session: dict[str, Any]) -> dict[str, Any]:
    slug = session.get("config", {}).get("caseSlug")
    found = get_case(slug)
    if not found:
        raise ValueError(f"Session refers to an unknown case: {slug}")
    return found


# ------------------------------------------------------------------ #
# Engagement metrics                                                  #
# ------------------------------------------------------------------ #


def engagement_metrics(session: dict[str, Any], transcript: list[dict[str, Any]]) -> dict[str, Any]:
    users = user_turns(transcript)
    user_words = sum(len(words(t["text"])) for t in users)
    c = _case_for(session)

    covered: dict[str, None] = dict.fromkeys(session.get("coveredIssueIds", []))
    for t in users:
        for issue_id in coverage_for(c, t["text"]):
            covered[issue_id] = None

    presentation = session.get("presentation")
    speaking_seconds = presentation.get("speakingSeconds") if presentation else None
    if speaking_seconds is None:
        speaking_seconds = _js_round((user_words / 130) * 60)

    return {
        "users": users,
        "userWords": user_words,
        "coveredIssues": list(covered),
        "totalIssues": len(c.get("issues", [])),
        "durationSeconds": session.get("elapsedSeconds"),
        "speakingSeconds": speaking_seconds,
    }


# ------------------------------------------------------------------ #
# Demo rubric                                                         #
# ------------------------------------------------------------------ #


def demo_criteria(session: dict[str, Any], transcript: list[dict[str, Any]]) -> list[dict[str, Any]]:
    c = _case_for(session)
    metrics = engagement_metrics(session, transcript)
    users = metrics["users"]
    user_words = metrics["userWords"]
    covered_issues = metrics["coveredIssues"]
    total_issues = metrics["totalIssues"]
    known = case_provision_keys(c)
    all_text = "\n".join(t["text"] for t in users)

    turn_metrics = []
    for t in users:
        cited = extract_provision_citations(t["text"])
        correct = [p for p in cited if p in known]
        turn_metrics.append(
            {
                "turn": t,
                "cited": cited,
                "correct": correct,
                "hasAuthority": bool(cited)
                or bool(re.search(r"\b(judgment|precedent|authority|constitution|held)\b", t["text"], re.IGNORECASE)),
                "hasReasoning": contains_marker(t["text"], REASONING_MARKERS),
                "hasTest": contains_marker(t["text"], TEST_MARKERS),
                "facts": facts_referenced(c, t["text"]),
                "courteous": contains_marker(t["text"], COURTESY_MARKERS),
                "signposted": contains_marker(t["text"], SIGNPOST_MARKERS),
            }
        )

    n = max(1, len(turn_metrics))
    authority_ratio = sum(1 for m in turn_metrics if m["hasAuthority"]) / n
    reasoning_ratio = sum(1 for m in turn_metrics if m["hasReasoning"]) / n
    test_ratio = sum(1 for m in turn_metrics if m["hasTest"]) / n
    fact_turn_ratio = sum(1 for m in turn_metrics if m["facts"] > 0) / n

    distinct_facts_set: set[str] = set()
    for i, m in enumerate(turn_metrics):
        for _ in range(m["facts"]):
            distinct_facts_set.add(f"f{i}")
    distinct_facts = len(distinct_facts_set)

    fact_depth = 0
    for t in users:
        fact_depth = max(fact_depth, facts_referenced(c, t["text"]))

    coverage_ratio = (len(covered_issues) / total_issues) if total_issues else 0
    signpost_ratio = sum(1 for m in turn_metrics if m["signposted"]) / n
    courtesy_ratio = sum(1 for m in turn_metrics if m["courteous"]) / n

    # Responses to the bench: a user turn that follows an assistant question and
    # engages with it in substance.
    ordered = sorted(transcript, key=lambda t: t["index"])
    challenges = 0
    answered = 0
    rebuttals = 0
    for i, t in enumerate(ordered):
        if t.get("role") != "assistant":
            continue
        prev = ordered[i - 1] if i > 0 else None
        challenges += 1
        nxt = ordered[i + 1] if i + 1 < len(ordered) else None
        if not nxt or nxt.get("role") != "user":
            continue
        next_words = len(words(nxt["text"]))
        engages = next_words >= 12 and (
            contains_marker(nxt["text"], REBUTTAL_MARKERS)
            or len(coverage_for(c, nxt["text"])) > 0
            or len(extract_provision_citations(nxt["text"])) > 0
            or (prev is not None and shared_terms(prev["text"], nxt["text"]) >= 2)
        )
        if engages:
            answered += 1
        if contains_marker(nxt["text"], REBUTTAL_MARKERS):
            rebuttals += 1
    response_ratio = (answered / challenges) if challenges else 0
    rebuttal_ratio = (rebuttals / n) if n else 0

    # Clarity signals
    all_sentences = [s for t in users for s in sentences(t["text"])]
    avg_sentence = (
        len(words(" ".join(all_sentences))) / len(all_sentences) if all_sentences else 0
    )
    if avg_sentence == 0:
        sentence_quality = 0
    elif avg_sentence < 10:
        sentence_quality = avg_sentence / 10
    elif avg_sentence <= 30:
        sentence_quality = 1
    else:
        sentence_quality = clamp(1 - (avg_sentence - 30) / 40, 0.15, 1)

    filler_count = count_markers(all_text, FILLERS)
    filler_per_100 = (filler_count / user_words) * 100 if user_words else 0
    filler_quality = clamp(1 - filler_per_100 / 3, 0, 1)
    length_adequacy = clamp(user_words / (40 * max(1, len(users))), 0, 1)

    has_ordered_sequence = bool(re.search(r"\b(first|firstly)\b", all_text, re.IGNORECASE)) and bool(
        re.search(r"\b(second|secondly|finally|in conclusion)\b", all_text, re.IGNORECASE)
    )
    has_conclusion = contains_marker(all_text, CONCLUSION_MARKERS)

    allocated = session.get("config", {}).get("durationMinutes", 0) * 60
    if allocated > 0:
        balance = clamp(1 - abs(user_words / (allocated * (130 / 60)) - 0.55) / 0.55, 0, 1)
    else:
        balance = None

    def ev(filter_fn: Callable[[dict[str, Any]], bool], limit: int = 3) -> list[dict[str, Any]]:
        out: list[dict[str, Any]] = []
        for m in turn_metrics:
            if filter_fn(m):
                out.append({"quote": quote_of(m["turn"]), "turnIndex": m["turn"]["index"]})
                if len(out) >= limit:
                    break
        return out

    scores: dict[str, dict[str, Any]] = {
        "legal-knowledge": {
            "score": _js_round(20 * (0.55 * authority_ratio + 0.45 * coverage_ratio)),
            "comment": (
                f"Authorities or provisions were named in {_js_round(authority_ratio * 100)}% of your submissions, and {len(covered_issues)} of {total_issues} issues before the court were engaged. "
                + ("Ground that is never touched cannot attract marks." if coverage_ratio < 1 else "Coverage of the issues was complete.")
            ),
            "evidence": ev(lambda m: m["hasAuthority"]),
        },
        "legal-reasoning": {
            "score": _js_round(20 * (0.65 * reasoning_ratio + 0.35 * test_ratio)),
            "comment": (
                f"{_js_round(reasoning_ratio * 100)}% of your submissions carried an express reason (\"because\", \"therefore\") and a legal test was articulated in {_js_round(test_ratio * 100)}% of them."
            ),
            "evidence": ev(lambda m: m["hasReasoning"] or m["hasTest"]),
        },
        "application-of-facts": {
            "score": _js_round(15 * (0.55 * fact_turn_ratio + 0.45 * clamp(fact_depth / 3, 0, 1))),
            "comment": (
                f"Material facts were engaged in {_js_round(fact_turn_ratio * 100)}% of your submissions; the densest single submission touched {fact_depth} distinct facts. "
                + f"Distinct facts referenced across the session: {distinct_facts}."
            ),
            "evidence": ev(lambda m: m["facts"] > 0),
        },
        "counterarguments": {
            "score": _js_round(15 * (0.55 * response_ratio + 0.45 * rebuttal_ratio)),
            "comment": (
                f"You answered {answered} of {challenges} points put to you, and used express rebuttal language in {_js_round(rebuttal_ratio * 100)}% of your submissions."
            ),
            "evidence": ev(lambda m: True, 2),
        },
        "advocacy-clarity": {
            "score": _js_round(10 * (0.6 * sentence_quality + 0.2 * filler_quality + 0.2 * length_adequacy)),
            "comment": (
                f"Average sentence length was {_js_round(avg_sentence)} words. "
                + (
                    f"{filler_count} filler expression(s) were counted across {user_words} words."
                    if filler_count
                    else "No filler expressions were counted."
                )
            ),
            "evidence": ev(lambda m: True, 1),
        },
        "structure": {
            "score": _js_round(
                10 * (0.5 * signpost_ratio + 0.3 * (1 if has_ordered_sequence else 0) + 0.2 * (1 if has_conclusion else 0))
            ),
            "comment": (
                f"Signposting appeared in {_js_round(signpost_ratio * 100)}% of submissions. "
                + ("An ordered sequence of submissions was visible." if has_ordered_sequence else "No ordered sequence ('first… then… finally') was discernible.")
                + (" A closing submission was delivered." if has_conclusion else " No closing submission was delivered.")
            ),
            "evidence": ev(lambda m: m["signposted"]),
        },
        "courtroom-communication": {
            "score": _js_round(5 * (0.6 * courtesy_ratio + 0.4 * response_ratio)),
            "comment": f"Courtroom courtesies and forms of address appeared in {_js_round(courtesy_ratio * 100)}% of submissions.",
            "evidence": ev(lambda m: m["courteous"], 2),
        },
        "time-management": {
            "score": None if balance is None else _js_round(5 * balance),
            "comment": (
                "No time limit was set for this session, so the use of time could not be assessed."
                if balance is None
                else f"You used {session.get('elapsedSeconds')}s of the allotted {allocated}s across {user_words} words of submissions."
            ),
            "evidence": [],
        },
    }

    out: list[dict[str, Any]] = []
    for criterion in SCORING_CRITERIA:
        s = scores[criterion["key"]]
        too_short = user_words < 60
        unavailable = (
            s["score"] is None
            or too_short
            or (criterion["key"] == "counterarguments" and challenges == 0)
        )
        score = None if unavailable else clamp(s["score"] if s["score"] is not None else 0, 0, criterion["max"])
        comment = s["comment"]
        if unavailable and s["score"] is not None:
            comment = (
                f"{s['comment']} Not scored: "
                f"{'the session did not contain enough material' if too_short else 'no challenge was put to you during the session'}."
            )
        out.append(
            {
                "key": criterion["key"],
                "label": criterion["label"],
                "max": criterion["max"],
                "score": score,
                "evidence": s["evidence"],
                "comment": comment,
            }
        )
    return out


# ------------------------------------------------------------------ #
# Live model path                                                     #
# ------------------------------------------------------------------ #


async def live_criteria(
    session: dict[str, Any], transcript: list[dict[str, Any]]
) -> dict[str, Any] | None:
    c = _case_for(session)
    transcript_text = format_transcript(transcript)

    result = await complete_chat(
        system=build_evaluation_system_prompt(),
        messages=[
            {
                "role": "user",
                "content": build_evaluation_user_prompt(
                    moot_case=c,
                    user_role=session["config"]["userRole"],
                    ai_role=session["config"]["aiRole"],
                    difficulty=session["config"]["difficulty"],
                    duration_seconds=session["elapsedSeconds"],
                    allotted_seconds=session["config"]["durationMinutes"] * 60,
                    hide_judgment=session["config"]["hideJudgment"],
                    transcript=transcript_text,
                    covered_issue_ids=session["coveredIssueIds"],
                ),
            }
        ],
        temperature=0.2,
        max_tokens=2400,
        json_mode=True,
    )

    parsed = parse_json_object(result.text)
    if not parsed or not parsed.get("criteria"):
        return None

    haystack = normalise(transcript_text)
    by_key: dict[str, Any] = {}
    for entry in parsed["criteria"]:
        by_key[entry.get("key") or ""] = entry

    criteria: list[dict[str, Any]] = []
    for criterion in SCORING_CRITERIA:
        raw = by_key.get(criterion["key"])
        if not raw:
            criteria.append(
                {
                    "key": criterion["key"],
                    "label": criterion["label"],
                    "max": criterion["max"],
                    "score": None,
                    "evidence": [],
                    "comment": "The examiner returned no assessment for this criterion.",
                }
            )
            continue

        evidence: list[dict[str, Any]] = []
        for e in raw.get("evidence") or []:
            quote = re.sub(r"\s+", " ", str(e.get("quote") or "")).strip()
            turn_index = e.get("turnIndex")
            turn_index = (
                int(turn_index)
                if isinstance(turn_index, (int, float))
                and not isinstance(turn_index, bool)
                and math.isfinite(turn_index)
                else -1
            )
            if len(quote) > 0 and normalise(quote) in haystack:
                evidence.append({"quote": quote, "turnIndex": turn_index})

        dropped = len(raw.get("evidence") or []) - len(evidence)
        raw_score = raw.get("score")
        numeric = (
            clamp(raw_score, 0, criterion["max"])
            if isinstance(raw_score, (int, float)) and not isinstance(raw_score, bool)
            else None
        )

        if numeric is None:
            criteria.append(
                {
                    "key": criterion["key"],
                    "label": criterion["label"],
                    "max": criterion["max"],
                    "score": None,
                    "evidence": evidence,
                    "comment": (raw.get("comment") or "").strip() or "Not assessable from the transcript.",
                }
            )
            continue

        if not evidence:
            criteria.append(
                {
                    "key": criterion["key"],
                    "label": criterion["label"],
                    "max": criterion["max"],
                    "score": None,
                    "evidence": [],
                    "comment": "Not scored: the examiner's supporting quotations could not be located in the transcript, so the assessment could not be verified.",
                }
            )
            continue

        criteria.append(
            {
                "key": criterion["key"],
                "label": criterion["label"],
                "max": criterion["max"],
                "score": numeric,
                "evidence": evidence,
                "comment": (raw.get("comment") or "").strip()
                + (
                    f" ({dropped} further quotation(s) were discarded because they did not appear in the transcript.)"
                    if dropped > 0
                    else ""
                ),
            }
        )

    # Guard against an obviously unusable evaluation.
    if all(criterion["score"] is None for criterion in criteria):
        return None

    return {"criteria": criteria, "model": parsed}


# ------------------------------------------------------------------ #
# Composition                                                         #
# ------------------------------------------------------------------ #


async def evaluate_session(*, session: dict[str, Any], transcript: list[dict[str, Any]]) -> dict[str, Any]:
    c = _case_for(session)
    provider = get_provider()
    metrics = engagement_metrics(session, transcript)

    criteria: list[dict[str, Any]]
    model: dict[str, Any] | None = None
    engine = "demo"
    engine_label = "Benchroom deterministic rubric (demo mode)"

    if provider.configured:
        try:
            live = await live_criteria(session, transcript)
            if live:
                criteria = live["criteria"]
                model = live["model"]
                engine = "live"
                engine_label = f"{provider.label} · {provider.model}"
            else:
                criteria = demo_criteria(session, transcript)
                engine_label = "Benchroom deterministic rubric (the model's evaluation could not be verified, so the rubric was used instead)"
        except Exception as err:  # noqa: BLE001 - mirrors the TS catch-all
            print("[benchroom] live evaluation failed, using the deterministic rubric", err, file=sys.stderr)
            criteria = demo_criteria(session, transcript)
            engine_label = "Benchroom deterministic rubric (the AI evaluation could not be completed, so the rubric was used instead)"
    else:
        criteria = demo_criteria(session, transcript)

    scored = [k for k in criteria if k["score"] is not None]
    overall = sum((k["score"] or 0) for k in scored)
    scored_max = sum(k["max"] for k in scored)
    unavailable_criteria = [
        {"key": k["key"], "label": k["label"], "reason": k["comment"]}
        for k in criteria
        if k["score"] is None
    ]

    users = user_turns(transcript)
    ranked = []
    for t in users:
        ranked.append(
            {
                "turn": t,
                "score": (
                    len(extract_provision_citations(t["text"])) * 3
                    + count_markers(t["text"], REASONING_MARKERS) * 2
                    + facts_referenced(c, t["text"]) * 2
                    + len(coverage_for(c, t["text"])) * 2
                    + count_markers(t["text"], TEST_MARKERS)
                ),
            }
        )
    ranked = [r for r in ranked if len(words(r["turn"]["text"])) >= 8]
    ranked.sort(key=lambda r: (-r["score"], r["turn"]["index"]))

    strongest = ranked[0] if ranked else None
    weakest = ranked[-1] if len(ranked) > 1 else None

    covered = metrics["coveredIssues"]
    missed = [i for i in c["issues"] if i["id"] not in covered]

    known = case_provision_keys(c)
    incorrect_references: list[dict[str, Any]] = []
    for t in users:
        for p in extract_provision_citations(t["text"]):
            if p in known:
                continue
            numeric = int(re.sub(r"[^0-9]", "", p) or "0")
            impossible_article = p.startswith("Article") and (numeric == 0 or numeric > 395)
            incorrect_references.append(
                {
                    "claim": p,
                    "turnIndex": t["index"],
                    "note": (
                        f"{p} does not exist: the Constitution has 395 articles."
                        if impossible_article
                        else f"{p} is not among the provisions engaged in this case. Confirm that it is the provision you intend to rely on."
                    ),
                }
            )
    incorrect_references = incorrect_references[:6]

    user_role = session["config"]["userRole"]
    opposing_framing = (
        c["argumentFraming"]["respondent"]
        if user_role in ("petitioner", "prosecution")
        else c["argumentFraming"]["petitioner"]
    )

    improvements = build_improvements(
        criteria=criteria,
        missed_count=len(missed),
        total_issues=len(c["issues"]),
        user_words=metrics["userWords"],
        user_turns=len(users),
    )

    suggested_counterarguments = opposing_framing[:4]

    weakest_issue = missed[0] if missed else (c["issues"][0] if c["issues"] else None)
    stronger_argument_example = None
    if weakest_issue:
        if c.get("materialFacts"):
            third = _strip_trailing_period(c["materialFacts"][0])
        else:
            third = "the record establishes the jurisdictional facts"
        fourth = (
            _strip_trailing_period(opposing_framing[0])
            if opposing_framing
            else "the contrary submission assumes its own conclusion"
        )
        stronger_argument_example = {
            "issueText": weakest_issue["text"],
            "text": " ".join(
                [
                    f"On the question whether {_strip_leading_whether(_strip_trailing_period(weakest_issue['text']))}, I would put it in four steps.",
                    f"First, the provision engaged is {' and '.join(weakest_issue['provisions'])}.",
                    "Second, the test the Court applies is set out in the provision itself, and the burden is on the party asserting the exception.",
                    f"Third, on the facts, {third}.",
                    f"Fourth, answering the contrary case, {fourth}.",
                    "For these reasons I submit that the answer to the question is in my client's favour.",
                ]
            ),
        }

    method = method_text(
        criteria=criteria,
        overall=overall,
        scored_max=scored_max,
        unavailable_criteria=unavailable_criteria,
        metrics=len(metrics["coveredIssues"]),
    )

    return {
        "sessionId": session["id"],
        "overall": overall,
        "scoredMax": scored_max,
        "criteria": criteria,
        "strongestArgument": (
            {
                "quote": quote_of(strongest["turn"]),
                "turnIndex": strongest["turn"]["index"],
                "reason": "This submission combined the most grounding signals in the transcript: provisions named, reasoning expressed, and material facts applied.",
            }
            if strongest
            else None
        ),
        "weakestArgument": (
            {
                "quote": quote_of(weakest["turn"]),
                "turnIndex": weakest["turn"]["index"],
                "reason": "This submission carried the fewest grounding signals: it advanced a position without naming a provision, expressing a reason, or anchoring itself in the material facts.",
            }
            if weakest
            else None
        ),
        "missedIssues": [
            {
                "issueId": i["id"],
                "text": i["text"],
                "note": "The session record shows no submission directed at this question.",
            }
            for i in missed
        ],
        "incorrectReferences": incorrect_references,
        "improvements": improvements,
        "suggestedCounterarguments": suggested_counterarguments,
        "strongerArgumentExample": stronger_argument_example,
        "unavailableCriteria": unavailable_criteria,
        "methodology": method,
        "engagement": {
            "userTurns": len(users),
            "userWords": metrics["userWords"],
            "speakingSeconds": metrics["speakingSeconds"],
            "coveredIssues": metrics["coveredIssues"],
            "totalIssues": metrics["totalIssues"],
            "durationSeconds": session["elapsedSeconds"],
        },
        "presentation": session.get("presentation") or None,
        "engine": engine,
        "engineLabel": engine_label,
    }


def _strip_trailing_period(s: str) -> str:
    return re.sub(r"\.$", "", s)


def _strip_leading_whether(s: str) -> str:
    return re.sub(r"^Whether\s+", "", s, flags=re.IGNORECASE)


def build_improvements(
    *,
    criteria: list[dict[str, Any]],
    missed_count: int,
    total_issues: int,
    user_words: int,
    user_turns: int,
) -> list[str]:
    out: list[str] = []

    def get(key: str) -> dict[str, Any] | None:
        for c in criteria:
            if c["key"] == key:
                return c
        return None

    def ratio(key: str) -> float:
        c = get(key)
        return c["score"] / c["max"] if c and c["score"] is not None else 1

    if missed_count > 0:
        out.append(
            f"Address every question before the court. {missed_count} of {total_issues} issues were never touched: a moot bench invariably notices silence on a ground."
        )
    if ratio("legal-knowledge") < 0.7:
        out.append(
            "Name the provision before the proposition. A submission that begins with the article or section, and then states what work it does, is far harder to resist than a submission that begins with the conclusion."
        )
    if ratio("legal-reasoning") < 0.7:
        out.append(
            "State the legal test explicitly before applying it, then apply it in the same order. Say \"the test is…, applying it to these facts…, therefore…\"."
        )
    if ratio("application-of-facts") < 0.7:
        out.append(
            "Return to the record. Cite the specific fact or document in issue on each point rather than arguing at the level of principle alone."
        )
    if ratio("counterarguments") < 0.7:
        out.append(
            "Answer the point that has just been put to you before moving on. Concede what must be conceded, then explain why it does not decide the case."
        )
    if ratio("advocacy-clarity") < 0.7:
        out.append(
            "Shorten your sentences and remove filler. In a moot, clarity is persuasion: one idea per sentence, and no sentence longer than thirty words."
        )
    if ratio("structure") < 0.7:
        out.append(
            "Signpost the argument. Open by telling the bench how many submissions you will make, then deliver them in that order and close with a distinct prayer."
        )
    if ratio("courtroom-communication") < 0.7:
        out.append(
            "Keep the forms of the court: address the bench correctly, and respond to questions directly rather than through the bench."
        )
    if user_words < 250 and user_turns > 0:
        out.append(
            "Speak at greater length. Very short submissions do not give the bench enough to assess, and they almost always mean the reasoning was left implicit."
        )

    return out[:7]


def method_text(
    *,
    criteria: list[dict[str, Any]],
    overall: int,
    scored_max: int,
    unavailable_criteria: list[dict[str, Any]],
    metrics: int,
) -> str:
    scored_count = sum(1 for c in criteria if c["score"] is not None)
    pct = _js_round((overall / scored_max) * 100) if scored_max else 0
    base = f"Overall score: {overall} out of {scored_max} ({pct}%), computed as the total of the {scored_count} criteria that could be assessed from this transcript."
    if not unavailable_criteria:
        return f"{base} All eight criteria were assessed."
    return (
        f"{base} {len(unavailable_criteria)} criterion(s) were not assessed — "
        + "; ".join(f"{u['label']}: {_strip_trailing_period(u['reason'])}" for u in unavailable_criteria)
        + ". No score was awarded for those, and they are excluded from the denominator."
    )


def scorecard_disclaimer() -> str:
    return SCORECARD_DISCLAIMER


def engine_labels() -> dict[str, str]:
    return {
        "demo": "Demo mode — deterministic rubric, not a language model",
        "live": "Live AI evaluation",
    }
