"""Deterministic courtroom engine (demo mode).

This runs when no AI credential is configured. It is not a language model: it
composes turns from the verified case material and from measurable properties
of what the practitioner actually wrote. It is deliberately transparent —
every surface that displays its output is labelled "Demo mode".

Design goals: stay in character, stay grounded in the case record, ask real
judicial questions, and never assert anything about the case that the corpus
does not contain.

Mirrors `src/lib/ai/demo-engine.ts`.
"""

from __future__ import annotations

import re
from typing import Any, Callable, Optional

from ..domain import AI_ROLE_LABELS, ROLE_LABELS  # noqa: F401  (labels used by callers)


# ------------------------------------------------------------------ #
# Text analysis helpers                                               #
# ------------------------------------------------------------------ #


def _normalise(s: str) -> str:
    return re.sub(r"[^a-z0-9]+", " ", s.lower()).strip()


STOP = {
    "the", "a", "an", "and", "or", "of", "to", "in", "is", "are", "was", "were",
    "be", "been", "that", "this", "it", "its", "as", "at", "by", "for", "from",
    "with", "on", "not", "no", "but", "if", "then", "than", "so", "such", "which",
    "who", "whom", "whose", "what", "when", "where", "how", "any", "all", "may",
    "can", "will", "would", "should", "shall", "must", "have", "has", "had",
    "there", "their", "they", "them", "his", "her", "our", "your", "my", "i",
}


def _keywords(s: str) -> list[str]:
    return [w for w in _normalise(s).split(" ") if len(w) > 3 and w not in STOP]


_ARTICLE_RE = re.compile(r"\barticle\s+(\d{1,3}[a-z]?)\b", re.IGNORECASE)
_SECTION_RE = re.compile(r"\bsections?\s+(\d{1,3}[a-z]?(?:\s*\(\s*\d+\s*\))?)", re.IGNORECASE)

_PROVISION_ARTICLE_RE = re.compile(r"\barticles?\s+([0-9]{1,3}[a-z]?)(?:\s*\(\s*\d+\s*\))?", re.IGNORECASE)
_PROVISION_SECTION_RE = re.compile(r"\bsections?\s+([0-9]{1,3}[a-z]?(?:\s*\(\s*\d+\s*\))?)", re.IGNORECASE)


def extract_provision_citations(text: str) -> list[str]:
    """Extracts Article and Section references from free text."""
    found: dict[str, bool] = {}
    for m in _ARTICLE_RE.finditer(text):
        found[f"Article {m.group(1)}"] = True
    for m in _SECTION_RE.finditer(text):
        digits = re.sub(r"\s+", "", m.group(1))
        found[f"Section {digits}"] = True
    return list(found)


def _provision_keys(label: str) -> list[str]:
    """Reduces a provision label such as "Article 19(1)(a) and 19(1)(g)" to keys."""
    out: dict[str, bool] = {}
    for m in _PROVISION_ARTICLE_RE.finditer(label):
        out[f"Article {m.group(1)}"] = True
    for m in _PROVISION_SECTION_RE.finditer(label):
        digits = re.sub(r"\s+", "", m.group(1))
        out[f"Section {digits}"] = True
    return list(out)


def case_provision_keys(c: dict[str, Any]) -> set[str]:
    keys: set[str] = set()
    for p in c.get("provisions", []):
        for k in _provision_keys(p["label"]):
            keys.add(k)
    for i in c.get("issues", []):
        for p in i.get("provisions", []):
            for k in _provision_keys(p):
                keys.add(k)
    return keys


def _issue_keyword_sets(c: dict[str, Any]) -> list[dict[str, Any]]:
    out = []
    for issue in c.get("issues", []):
        words: set[str] = set(_keywords(issue.get("text", "")))
        for p in issue.get("provisions", []):
            words.update(_keywords(p))
        out.append({"id": issue["id"], "issue": issue, "words": words})
    return out


def coverage_for(c: dict[str, Any], text: str) -> list[str]:
    user_words = set(_keywords(text))
    hits: list[str] = []
    for item in _issue_keyword_sets(c):
        words = item["words"]
        if not words:
            continue
        overlap = 0
        for w in user_words:
            if w in words:
                overlap += 1
        # Two substantive terms on the correct issue is enough to count as engaged.
        if overlap >= 2:
            hits.append(item["id"])
    return hits


COURTESY_RE = re.compile(
    r"\b(my lord|my lady|your lordship|your ladyship|your honour|your honors|respectfully|if the court pleases|may it please|with respect)\b",
    re.IGNORECASE,
)

REASONING_MARKERS = [
    "because", "therefore", "since", "as such", "inasmuch", "the test", "the standard",
    "consequently", "it follows", "for the reason", "on the ground", "in so far as",
]

CONCESSION_RE = re.compile(
    r"\b(i concede|we concede|i accept that|it is true that|admittedly|there is no dispute|i do not dispute|i cannot dispute)\b",
    re.IGNORECASE,
)

# Counsel sidestepping the question the bench put: the bench brings them back.
DODGE_RE = re.compile(
    r"\b(in any event|in any case|be that as it may|regardless|at any rate|that said|"
    r"that having been said|leaving that aside|setting that aside|putting that to one side|"
    r"as i was saying|as i said|moving on|more importantly|needless to say)\b",
    re.IGNORECASE,
)


def _contains_any(text: str, markers: list[str]) -> bool:
    t = text.lower()
    return any(m in t for m in markers)


def _has_fact_anchor(c: dict[str, Any], text: str) -> bool:
    t = _normalise(text)
    hits = 0
    for fact in c.get("materialFacts", []):
        words = _keywords(fact)[:8]
        if any(w in t for w in words):
            hits += 1
    return hits > 0


def _to_int32(n: int) -> int:
    n &= 0xFFFFFFFF
    return n - 0x100000000 if n >= 0x80000000 else n


def _pick(options: list[Any], seed: str, salt: int) -> Any:
    """Deterministic index selection: stable for identical inputs, varied across turns."""
    h = _to_int32(2166136261 ^ salt)
    for ch in seed:
        h = _to_int32(h ^ ord(ch))
        h = _to_int32(h * 16777619)
    idx = abs(h) % len(options)
    return options[idx]


# ------------------------------------------------------------------ #
# Tone                                                                #
# ------------------------------------------------------------------ #

ABUSE_RE = re.compile(
    r"\b(idiot|imbecile|moron|stupid|dumb|fool|shut up|useless|worthless|incompetent|nonsense|rubbish|garbage|trash|loser|pathetic|clown|fraud|corrupt|bastard|damn|hell|shit|fuck\w*|screw you|piss off|bloody)\b",
    re.IGNORECASE,
)

PERSONAL_ATTACK_RE = re.compile(
    r"\byou(?:'re| are| r)?\s+(?:just\s+|so\s+|a\s+|an\s+|such\s+)*(liar|corrupt|biased|useless|stupid|idiot|incompetent|fake|fraud|dumb|worthless|thief)\b",
    re.IGNORECASE,
)

HOSTILE_RE = re.compile(
    r"\b(ridiculous|absurd|preposterous|outrageous|don'?t lecture|stop asking|you don'?t know|you are wrong|you'?re wrong|you have no idea|who do you think you are|don'?t waste|how dare you)\b",
    re.IGNORECASE,
)

FRUSTRATED_RE = re.compile(
    r"\b(i (?:do not|don'?t) know|i give up|this is pointless|makes no sense|i can'?t (?:do this|continue|go on)|i am lost|so confusing|too confusing|help me|what do you want(?: from me)?|i am stuck|no idea what|i am (?:so )?confused)\b",
    re.IGNORECASE,
)

GRATEFUL_RE = re.compile(
    r"\b(thank you|thanks|thankyou|grateful|kind of you|much appreciated|i appreciate (?:it|that))\b",
    re.IGNORECASE,
)

EMOTIONAL_RE = re.compile(
    r"\b(i am (?:angry|upset|hurt|scared|worried|anxious|sad)|i'?m (?:angry|upset|hurt|scared|worried|anxious|sad)|it(?:'s| is) unfair|this is unfair|injustice|i feel|please understand|i beg you|my client is (?:suffering|in pain|dying)|this is personal)\b",
    re.IGNORECASE,
)

GRUDGE_RE = re.compile(
    r"\b(personal|grudge|against me|you always|you never|you hate me|revenge|vendetta|my enemy|out to get me)\b",
    re.IGNORECASE,
)

SMALLTALK_RE = re.compile(
    r"\b(hello|hi|hey|good morning|good afternoon|good evening|how are you|how'?s it going|who are you|what are you|are you (?:a )?(?:robot|ai|human|real)|what is your name|lol|haha|nice to meet you)\b",
    re.IGNORECASE,
)


def _detect_tone(text: str) -> dict[str, bool]:
    word_count = len(re.split(r"\s+", text.strip()))
    abuse = bool(ABUSE_RE.search(text)) or bool(PERSONAL_ATTACK_RE.search(text))
    emotional = (not abuse) and (bool(EMOTIONAL_RE.search(text)) or bool(GRUDGE_RE.search(text)))
    frustrated = (not abuse) and (not emotional) and bool(FRUSTRATED_RE.search(text))
    hostile = (not abuse) and bool(HOSTILE_RE.search(text))
    grateful = (not abuse) and (not emotional) and bool(GRATEFUL_RE.search(text))
    smalltalk = (
        (not abuse)
        and (not hostile)
        and word_count <= 12
        and bool(SMALLTALK_RE.search(text))
        and (not _contains_any(text, REASONING_MARKERS))
        and len(extract_provision_citations(text)) == 0
    )
    return {
        "abuse": abuse,
        "hostile": hostile,
        "smalltalk": smalltalk,
        "emotional": emotional,
        "frustrated": frustrated,
        "grateful": grateful,
    }


def _echo_of(text: str, max_words: int = 6) -> str:
    """A short, verbatim-feeling echo of the practitioner's own words."""
    words = [w for w in _normalise(text).split(" ") if w]
    sliced = " ".join(words[:max_words])
    return f"{sliced}…" if len(words) > max_words else sliced


# ------------------------------------------------------------------ #
# Reactions                                                           #
# ------------------------------------------------------------------ #

_TurnContext = dict[str, Any]
_Reaction = dict[str, str]
_Reactor = Callable[[_TurnContext, str], _Reaction]

ABUSE_BENCH: list[_Reactor] = [
    lambda ctx, echo: {
        "say": f'Counsel, I will not have that language in this Court. You are an officer of the Court, and you will address the bench with respect. What you have just said — "{echo}" — does not advance your case one inch. We were on {ctx["issueLabel"]}. Take a breath, and answer that.',
        "label": "Rebuke discourteous conduct and return to the issue",
    },
    lambda ctx, echo: {
        "say": f"That is quite enough of that. The Court is not interested in your temper; it is interested in your submissions. Return to {ctx['issueLabel']} and confine yourself to the record.",
        "label": "Rebuke discourteous conduct and return to the issue",
    },
    lambda ctx, echo: {
        "say": f"Counsel, you will conduct yourself properly here. I have heard the words and I have noted them; they will do you no good. Now, once more: what is your answer on {ctx['issueLabel']}?",
        "label": "Rebuke discourteous conduct and return to the issue",
    },
]

ABUSE_OPPOSING: list[_Reactor] = [
    lambda ctx, echo: {
        "say": f'My learned friend mistakes volume for argument. I will say this once: what you just said — "{echo}" — is not a submission, and the Court will treat it as it deserves. Answer on {ctx["issueLabel"]}, if you can.',
        "label": "Meet the discourtesy and press the issue",
    },
    lambda ctx, echo: {
        "say": f"I have been called worse in this Court, and by better advocates. If that is the best my learned friend can do, the Court may draw its own conclusion. I leave the insult where it lies and repeat my question on {ctx['issueLabel']}.",
        "label": "Meet the discourtesy and press the issue",
    },
    lambda ctx, echo: {
        "say": f"My learned friend's temper is not a submission, and I will not be drawn into it. We are here for one question: {ctx['issueLabel']}. Do you have an answer, or shall I take the silence as one?",
        "label": "Meet the discourtesy and press the issue",
    },
]

HOSTILE_BENCH: list[_Reactor] = [
    lambda ctx, echo: {
        "say": f"Counsel, that tone will not serve you. I will ask once more, calmly: on {ctx['issueLabel']}, what is your submission?",
        "label": "Keep the temperature down and press the issue",
    },
    lambda ctx, echo: {
        "say": f"I will overlook the manner and keep to the matter. {ctx['issueLabel']} — answer me straight.",
        "label": "Keep the temperature down and press the issue",
    },
    lambda ctx, echo: {
        "say": f"You may think that heat is persuasion. It is not. On {ctx['issueLabel']}, what exactly are you asking the Court to accept?",
        "label": "Keep the temperature down and press the issue",
    },
]

HOSTILE_OPPOSING: list[_Reactor] = [
    lambda ctx, echo: {
        "say": f"My learned friend protests loudly and says little. On {ctx['issueLabel']}, the Court is still waiting.",
        "label": "Meet the tone and press the issue",
    },
    lambda ctx, echo: {
        "say": f"Strong words, counsel. Now let us have a strong argument on {ctx['issueLabel']}.",
        "label": "Meet the tone and press the issue",
    },
    lambda ctx, echo: {
        "say": f"I will not take the bait, and the Court will not take the tone. {ctx['issueLabel']} — your answer.",
        "label": "Meet the tone and press the issue",
    },
]

SMALLTALK_BENCH: list[_Reactor] = [
    lambda ctx, echo: {
        "say": f"Counsel, the courtesies are for before the Court sits. We are in session. Address me on {ctx['issueLabel']}.",
        "label": "Recall counsel to the business of the court",
    },
    lambda ctx, echo: {
        "say": f"We are not here to discuss me, counsel. We are here to decide {ctx['issueLabel']}. Begin.",
        "label": "Recall counsel to the business of the court",
    },
    lambda ctx, echo: {
        "say": f"Save the pleasantries; they will not decide this case. The question before you is {ctx['issueLabel']}.",
        "label": "Recall counsel to the business of the court",
    },
]

SMALLTALK_OPPOSING: list[_Reactor] = [
    lambda ctx, echo: {
        "say": f"We are not here to chat, my learned friend. You have a case to make — kindly make it. On {ctx['issueLabel']}, what is your answer?",
        "label": "Recall counsel to the business of the court",
    },
    lambda ctx, echo: {
        "say": f"I did not come to this Court for a conversation. The record, counsel: {ctx['issueLabel']}.",
        "label": "Recall counsel to the business of the court",
    },
    lambda ctx, echo: {
        "say": f"Charm will not carry your case. The question is {ctx['issueLabel']} — meet it.",
        "label": "Recall counsel to the business of the court",
    },
]

EMOTION_BENCH: list[_Reactor] = [
    lambda ctx, echo: {
        "say": f"I hear you, counsel, and I do not doubt that this weighs on you. But a courtroom answers to the law, not to the feeling. Show me where the law takes your side on {ctx['issueLabel']}.",
        "label": "Acknowledge the strain and return to the law",
    },
    lambda ctx, echo: {
        "say": f"Whatever lies behind this for you, the Court can only act on the record. Put the feeling to one side for a moment, and take me to the provision behind {ctx['issueLabel']}.",
        "label": "Acknowledge the strain and return to the law",
    },
    lambda ctx, echo: {
        "say": f"I understand that this matters to you personally. It matters to the Court too — which is exactly why it must be argued, and not merely felt. On {ctx['issueLabel']}, what is your submission?",
        "label": "Acknowledge the strain and return to the law",
    },
]

EMOTION_OPPOSING: list[_Reactor] = [
    lambda ctx, echo: {
        "say": f"I accept that this is personal to you. It is not, however, an argument. The law does not bend to a grievance, and the Court will not follow one. Meet the point on {ctx['issueLabel']}.",
        "label": "Refuse the grievance as a submission and press the issue",
    },
    lambda ctx, echo: {
        "say": f"Your feeling is real; your submission, so far, is not. On {ctx['issueLabel']}, do you have anything the Court can act on?",
        "label": "Refuse the grievance as a submission and press the issue",
    },
    lambda ctx, echo: {
        "say": f"If this is a grudge, my learned friend has come to the wrong forum. This is a court of law. Answer on {ctx['issueLabel']}.",
        "label": "Refuse the grievance as a submission and press the issue",
    },
]

FRUSTRATION_BENCH: list[_Reactor] = [
    lambda ctx, echo: {
        "say": f"Do not lose your footing, counsel. Take it slowly. The question is narrow: {ctx['issueLabel']}. Answer that one thing first, and the rest will follow.",
        "label": "Steady counsel and narrow the question",
    },
    lambda ctx, echo: {
        "say": f"This is not a trap, and there is no hidden answer. Take me to the provision and to the test — begin with {ctx['issueLabel']}.",
        "label": "Steady counsel and narrow the question",
    },
    lambda ctx, echo: {
        "say": f"Then I will make it simpler. Forget the rest of it for now. {ctx['issueLabel']} — what is the one sentence you want the Court to accept?",
        "label": "Steady counsel and narrow the question",
    },
]

FRUSTRATION_OPPOSING: list[_Reactor] = [
    lambda ctx, echo: {
        "say": f"My learned friend need not despair, but nor can he leave the question unanswered. On {ctx['issueLabel']}, take your best point and put it.",
        "label": "Press the issue without relenting",
    },
    lambda ctx, echo: {
        "say": f"If the argument is difficult, that is because it is weak — not because I have been unfair. Try it again on {ctx['issueLabel']}.",
        "label": "Press the issue without relenting",
    },
    lambda ctx, echo: {
        "say": f"I am not here to trap you; I am here to test you. So test yourself on {ctx['issueLabel']}, and tell the Court what you have.",
        "label": "Press the issue without relenting",
    },
]

GRATITUDE_BENCH: list[_Reactor] = [
    lambda ctx, echo: {
        "say": f"Noted, counsel. Now, to the substance: {ctx['issueLabel']}.",
        "label": "Acknowledge and return to the issue",
    },
    lambda ctx, echo: {
        "say": f"The courtesy is appreciated and unnecessary. To the point — {ctx['issueLabel']}.",
        "label": "Acknowledge and return to the issue",
    },
    lambda ctx, echo: {
        "say": f"You are welcome. But the Court still needs your answer on {ctx['issueLabel']}.",
        "label": "Acknowledge and return to the issue",
    },
]

GRATITUDE_OPPOSING: list[_Reactor] = [
    lambda ctx, echo: {
        "say": f"My learned friend is most generous. I will not mistake courtesy for concession. On {ctx['issueLabel']}, we were not finished.",
        "label": "Acknowledge and return to the issue",
    },
    lambda ctx, echo: {
        "say": f"I am glad we agree on something. We do not agree on {ctx['issueLabel']}, so let us return there.",
        "label": "Acknowledge and return to the issue",
    },
    lambda ctx, echo: {
        "say": f"Kind words, counsel, and noted. Now your answer on {ctx['issueLabel']}.",
        "label": "Acknowledge and return to the issue",
    },
]


def _bench_or_opposing(ai_role: str) -> bool:
    return ai_role != "opposing-counsel"


def _react(
    bank: dict[str, list[_Reactor]],
    ai_role: str,
    ctx: _TurnContext,
    echo: str,
    seed: str,
) -> _Reaction:
    bench = _bench_or_opposing(ai_role)
    reactor = _pick(bank["bench"] if bench else bank["opposing"], seed, 11)
    return reactor(ctx, echo)


# ------------------------------------------------------------------ #
# Composition                                                         #
# ------------------------------------------------------------------ #


def _courtesy_for(role: str) -> str:
    if role == "opposing-counsel":
        return "My learned friend."
    if role == "judicial-bench":
        return "Counsel,"
    return "Counsel."


def _contrary_point(c: dict[str, Any], user_role: str, seed: str, salt: int) -> dict[str, str]:
    against_user = (
        c["argumentFraming"]["respondent"]
        if user_role in ("petitioner", "prosecution")
        else c["argumentFraming"]["petitioner"]
    )
    side = (
        "the answering side"
        if user_role in ("petitioner", "prosecution")
        else "the moving party"
    )
    return {"text": _pick(against_user, seed, salt), "side": side}


JUDGE_QUESTIONS: list[Callable[[dict[str, Any], _TurnContext], _Reaction]] = [
    lambda c, ctx: {
        "say": "Which provision are you relying on for that submission, and on what basis do you say the restriction it contemplates is, or is not, reasonable?",
        "label": f"Identify the provision engaged on {ctx['issueLabel']}",
    },
    lambda c, ctx: {
        "say": "You have stated the conclusion. State the test you are applying, in the order in which the Court is to apply it.",
        "label": f"State the legal test for {ctx['issueLabel']}",
    },
    lambda c, ctx: {
        "say": f"Assume the Court accepts your reading of the provision. What then follows on the facts recorded at {ctx['factAnchor']}?",
        "label": "Apply the provision to the material facts",
    },
    lambda c, ctx: {
        "say": "The authority you are relying on — was the decision rendered on the same footing of facts as we have here, or is the similarity only at the level of the general principle?",
        "label": "Applicability of the authority",
    },
    lambda c, ctx: {
        "say": "I want to be clear about the distinction you are drawing: which part of your submission is a finding of fact, and which part is an interpretation of law?",
        "label": "Separate fact from legal interpretation",
    },
    lambda c, ctx: {
        "say": "What relief exactly are you seeking from this Court, and on which provision does the Court's power to grant it rest?",
        "label": "Formulate the relief sought",
    },
    lambda c, ctx: {
        "say": "You have asserted it, counsel, but the Court cannot act on assertion. Take me to the source — which provision, and which words of it, does your claim rest on?",
        "label": "Demand the source of the proposition",
    },
    lambda c, ctx: {
        "say": f"That is not the question I asked you. I asked whether the Court should accept your position on {ctx['issueLabel']}. Answer that, and nothing else for now.",
        "label": "Pin counsel to the question actually asked",
    },
    lambda c, ctx: {
        "say": f"Counsel, you are drifting from the point. Come back to the question the Court put to you. On {ctx['issueLabel']}, what is your answer?",
        "label": "Interrupt a digression and return counsel to the question",
    },
    lambda c, ctx: {
        "say": "If the Court were to doubt you on that, your whole case would rest on it. Produce the authority, and tell the Court what it decided, as distinct from what it merely observed.",
        "label": "Require the authority relied on and its holding",
    },
]

# Roles in which the deterministic engine speaks from the bench.
_JUDGE_ROLES = ("presiding-judge", "judicial-bench", "full-courtroom")


def _opposing_move_0(c: dict[str, Any], ctx: _TurnContext, seed: str) -> _Reaction:
    point = _contrary_point(c, ctx["userRole"], seed, 3)
    return {
        "say": f"My learned friend's submission assumes its own conclusion. My case on behalf of {point['side']} is this: {_lowercase_first(point['text'])} How do you answer that?",
        "label": f"Put the contrary case on {ctx['issueLabel']}",
    }


def _opposing_move_4(c: dict[str, Any], ctx: _TurnContext, seed: str) -> _Reaction:
    petitioner = c["argumentFraming"]["petitioner"]
    prior = _pick(petitioner, seed, 9) if len(petitioner) > 1 else None
    return {
        "say": f"I note what was said earlier in support of the position — {_lowercase_first(prior) if prior else 'that the balance of convenience favours the petitioner'} You now appear to put it differently. Is the ground abandoned, or only reordered?",
        "label": "Identify a shift in the ground taken",
    }


OPPOSING_MOVES: list[Callable[[dict[str, Any], _TurnContext, str], _Reaction]] = [
    _opposing_move_0,
    lambda c, ctx, seed: {
        "say": "Even accepting your construction of the provision, the consequence you invite is not the only consequence available on the language used. If the Court reads it as I do, does your argument survive?",
        "label": "Test the consequence of the construction",
    },
    lambda c, ctx, seed: {
        "say": "You have not taken me to the provision itself. Take me to the words, and explain what work they do that the general principle cannot do on its own.",
        "label": "Require the text of the provision",
    },
    lambda c, ctx, seed: {
        "say": f"On your own account of the facts at {ctx['factAnchor']}, the harm you complain of is remote from the interest the provision protects. Why is that not fatal to the claim?",
        "label": "Challenge the factual foundation",
    },
    _opposing_move_4,
]


def _lowercase_first(s: str) -> str:
    return s[:1].lower() + s[1:]


def _capitalise_first(s: str) -> str:
    return s[:1].upper() + s[1:]


def _trim_fact(fact: str) -> str:
    cleaned = re.sub(r"^[A-Z][^.]*?—\s*", "", fact)
    return f"{cleaned[:87]}…" if len(cleaned) > 90 else cleaned


def _issue_label(text: str) -> str:
    """A clean label for an issue that reads correctly inside a sentence.

    Issue text is framed as a question ("Whether the amending power ... is
    unlimited ..."). Stripping "Whether" leaves a bare clause that breaks the
    grammar of the sentences it is dropped into, so the form is kept and only
    the leading capital and any trailing full stop are removed:
    "whether the amending power ... is unlimited ...".
    """
    label = re.sub(r"\.$", "", text).strip()
    if label[:7].lower() == "whether":
        label = "whether" + label[7:]
    return label


def _make_context(
    c: dict[str, Any],
    history: list[Any],
    covered_issue_ids: list[str],
    user_role: str,
) -> _TurnContext:
    issues = c.get("issues", [])
    uncovered = next((i for i in issues if i["id"] not in covered_issue_ids), issues[0] if issues else None)

    material_facts = c.get("materialFacts", [])
    if material_facts:
        idx = min(len(history), len(material_facts) - 1)
        fact_line: Optional[str] = material_facts[idx]
    else:
        fact_line = None

    issue_text = uncovered.get("text") if uncovered else None
    return {
        "issueLabel": (
            _issue_label(issue_text) if issue_text else "the issue before the court"
        ),
        "factAnchor": _trim_fact(fact_line) if fact_line else "the record",
        "userRole": user_role,
    }


# ------------------------------------------------------------------ #
# Opening turn                                                        #
# ------------------------------------------------------------------ #


def demo_opening(
    *,
    moot_case: dict[str, Any],
    user_role: str,
    ai_role: str,
    difficulty: str,
    hide_judgment: bool,
) -> dict[str, Any]:
    c = moot_case
    first_issue = c["issues"][0] if c.get("issues") else None
    seed = f"{c['slug']}:opening:{ai_role}:{user_role}"

    if first_issue:
        issue_label = _issue_label(first_issue["text"])
    else:
        issue_label = "the question before the court"

    if ai_role == "opposing-counsel":
        point = _pick(c["argumentFraming"]["respondent"], seed, 1)
        return {
            "say": f"Good morning. I appear for the respondent. Before we spend time on anything else, let me put my case squarely. {_capitalise_first(point)} Will my learned friend address that before going further?",
            "uncertainty": None,
            "questions_asked": ["Respond to the respondent's principal objection"],
            "covered_issue_ids": [],
        }

    if ai_role == "full-courtroom":
        point = _pick(c["argumentFraming"]["respondent"], seed, 2)
        return {
            "say": (
                "The Bench: Court is in session. This bench is constituted, and "
                "opposing counsel appears for the respondent. Counsel, before we hear "
                f"anything else, tell us the precise question you invite the Court to decide — {issue_label}. "
                "Opposing counsel: And for the respondent, I will say at once: "
                f"{_lowercase_first(point)}"
            ),
            "uncertainty": None,
            "questions_asked": [f"Fix the question before the court: {issue_label}"],
            "covered_issue_ids": [],
        }

    pressure = (
        "The bench is not minded to allow a survey of the whole case. Come to the provision and to the test."
        if difficulty in ("Senior Counsel", "Advanced")
        else "Take your own time, but keep to the question."
    )

    return {
        "say": (
            f"Court is in session. Counsel, we will take up {issue_label}. {pressure} "
            "Begin — and tell the Court at the outset which provision you rely on, and why."
        ),
        "uncertainty": None,
        "questions_asked": [f"Commence on {issue_label}"],
        "covered_issue_ids": [],
    }


# ------------------------------------------------------------------ #
# In-session turn                                                     #
# ------------------------------------------------------------------ #


def demo_turn(
    *,
    moot_case: dict[str, Any],
    user_role: str,
    ai_role: str,
    difficulty: str,
    hide_judgment: bool,
    history: list[Any],
    user_text: str,
    covered_issue_ids: list[str],
) -> dict[str, Any]:
    c = moot_case

    covered_now = coverage_for(c, user_text)
    covered = list(dict.fromkeys([*covered_issue_ids, *covered_now]))

    cited = extract_provision_citations(user_text)
    known = case_provision_keys(c)
    unknown_sections = [p for p in cited if p.startswith("Section") and p not in known]

    last_user_turn = next((t for t in reversed(history) if t.get("role") == "user"), None)
    earlier_text = (last_user_turn.get("text", "") if last_user_turn else "").lower()
    shifted_ground = (
        bool(last_user_turn)
        and _contains_any(user_text, ["i now submit", "alternatively", "in the alternative", "rather"])
        and not _contains_any(earlier_text, ["alternatively", "in the alternative"])
    )

    conceded = bool(CONCESSION_RE.search(user_text))
    no_reasoning = (not _contains_any(user_text, REASONING_MARKERS)) and len(re.split(r"\s+", user_text)) > 25
    fact_anchor_used = _has_fact_anchor(c, user_text)
    courteous = bool(COURTESY_RE.search(user_text))

    ctx = _make_context(c, history, covered, user_role)

    seed = f"{c['slug']}:{len(history)}:{user_text[:48]}"

    uncertainty: Optional[str] = None
    questions_asked: list[str] = []

    def _speak(bench_say: str, with_opposing: bool = True) -> str:
        """Label the voices of a full courtroom; speak plainly in every other role."""
        if ai_role != "full-courtroom":
            return bench_say
        if not with_opposing:
            return f"The Bench: {bench_say}"
        opp = _pick([OPPOSING_MOVES[0], OPPOSING_MOVES[1]], seed, 11)(c, ctx, seed)
        return f"The Bench: {bench_say} Opposing counsel: {opp['say']}"

    # 1. Unverifiable authority — say so plainly, in every role.
    if unknown_sections:
        uncertainty = (
            f"I cannot verify {', '.join(unknown_sections)} against the material for this case, "
            "so I am not able to treat it as settled. Kindly confirm the statute and the section number."
        )
        questions_asked.append("Confirm the authority relied on")
        return {
            "say": _speak(f"Before you go on — {_lowercase_first(uncertainty)}", with_opposing=False),
            "uncertainty": uncertainty,
            "questions_asked": questions_asked,
            "covered_issue_ids": covered,
        }

    # 2. Read the room. Before the engine presses on the merits, it answers the
    #    practitioner's manner the way a person would — discourtesy, a personal
    #    stake, a plain plea for help. Abuse and grievance always draw a response;
    #    milder hostility only displaces a real argument when nothing substantive
    #    was put. This never invents law: each reaction hands counsel back to the
    #    issue on the record.
    tone = _detect_tone(user_text)
    substantive = len(cited) > 0 or (
        _contains_any(user_text, REASONING_MARKERS)
        and len(re.split(r"\s+", user_text.strip())) > 25
    )

    if tone["abuse"]:
        tone_bank: Optional[dict[str, list[_Reactor]]] = {"bench": ABUSE_BENCH, "opposing": ABUSE_OPPOSING}
    elif tone["emotional"]:
        tone_bank = {"bench": EMOTION_BENCH, "opposing": EMOTION_OPPOSING}
    elif tone["smalltalk"]:
        tone_bank = {"bench": SMALLTALK_BENCH, "opposing": SMALLTALK_OPPOSING}
    elif tone["grateful"] and not substantive:
        tone_bank = {"bench": GRATITUDE_BENCH, "opposing": GRATITUDE_OPPOSING}
    elif tone["hostile"] and not substantive:
        tone_bank = {"bench": HOSTILE_BENCH, "opposing": HOSTILE_OPPOSING}
    elif tone["frustrated"] and not substantive:
        tone_bank = {"bench": FRUSTRATION_BENCH, "opposing": FRUSTRATION_OPPOSING}
    else:
        tone_bank = None

    if tone_bank:
        reaction = _react(tone_bank, ai_role, ctx, _echo_of(user_text), seed)
        questions_asked.append(reaction["label"])
        return {
            "say": _speak(reaction["say"], with_opposing=False),
            "uncertainty": None,
            "questions_asked": questions_asked,
            "covered_issue_ids": covered,
        }

    # 3. Counsel dodged the question or moved off it: the bench pins them back.
    dodge = bool(DODGE_RE.search(user_text)) and len(re.split(r"\s+", user_text)) > 12
    if dodge and ai_role in _JUDGE_ROLES:
        q = JUDGE_QUESTIONS[8](c, ctx)
        questions_asked.append(q["label"])
        return {
            "say": _speak(q["say"]),
            "uncertainty": None,
            "questions_asked": questions_asked,
            "covered_issue_ids": covered,
        }

    # 4. Judge asking for the provision, where counsel has argued without one.
    if (
        ai_role in _JUDGE_ROLES
        and len(cited) == 0
        and len(re.split(r"\s+", user_text)) > 18
    ):
        q = _pick([JUDGE_QUESTIONS[0], JUDGE_QUESTIONS[6]], seed, 4)(c, ctx)
        questions_asked.append(q["label"])
        return {
            "say": _speak(f"Counsel, you have made a submission of substance but I do not yet have the source of it. {q['say']}"),
            "uncertainty": None,
            "questions_asked": questions_asked,
            "covered_issue_ids": covered,
        }

    # 5. The practitioner conceded a point: hold them to it.
    if conceded:
        move = (
            "I am grateful for the concession, and I will hold my learned friend to it."
            if ai_role == "opposing-counsel"
            else "That concession is noted and will be recorded."
        )
        q = OPPOSING_MOVES[1](c, ctx, seed) if ai_role == "opposing-counsel" else JUDGE_QUESTIONS[3](c, ctx)
        questions_asked.append(q["label"])
        return {
            "say": _speak(f"{move} {q['say']}"),
            "uncertainty": None,
            "questions_asked": questions_asked,
            "covered_issue_ids": covered,
        }

    # 5. No reasoning offered on a long turn.
    if no_reasoning:
        q = JUDGE_QUESTIONS[1](c, ctx)
        questions_asked.append(q["label"])
        opener = (
            "My learned friend has stated a conclusion, not an argument."
            if ai_role == "opposing-counsel"
            else "Counsel, the bench is being asked to accept a conclusion without the route to it."
        )
        return {
            "say": _speak(f"{opener} {q['say']}"),
            "uncertainty": None,
            "questions_asked": questions_asked,
            "covered_issue_ids": covered,
        }

    # 6. A shift in the ground, if one is visible.
    if shifted_ground:
        q = OPPOSING_MOVES[4](c, ctx, seed)
        questions_asked.append(q["label"])
        return {
            "say": _speak(q["say"]),
            "uncertainty": None,
            "questions_asked": questions_asked,
            "covered_issue_ids": covered,
        }

    # 7. Everything else: vary by role and by what the practitioner actually did.
    judge_bank = JUDGE_QUESTIONS if fact_anchor_used else [JUDGE_QUESTIONS[2], JUDGE_QUESTIONS[4], JUDGE_QUESTIONS[0]]
    opposing_bank = [OPPOSING_MOVES[0], OPPOSING_MOVES[1]] if fact_anchor_used else OPPOSING_MOVES

    if ai_role == "full-courtroom":
        judge_q = _pick(JUDGE_QUESTIONS, seed, 5)(c, ctx)
        opp = _pick(opposing_bank, seed, 6)(c, ctx, seed)
        questions_asked.extend([judge_q["label"], opp["label"]])
        return {
            "say": f"The Bench: {judge_q['say']} Opposing counsel: {opp['say']}",
            "uncertainty": None,
            "questions_asked": questions_asked,
            "covered_issue_ids": covered,
        }

    if ai_role == "opposing-counsel":
        move = _pick(opposing_bank, seed, 7)(c, ctx, seed)
        questions_asked.append(move["label"])
        prefix = "" if courteous else "We may dispense with the courtesies. "
        return {
            "say": f"{prefix}{move['say']}",
            "uncertainty": None,
            "questions_asked": questions_asked,
            "covered_issue_ids": covered,
        }

    question = _pick(judge_bank, seed, 8)(c, ctx)
    questions_asked.append(question["label"])

    if hide_judgment and len(covered) >= len(c.get("issues", [])) and difficulty != "Beginner":
        return {
            "say": "You have now addressed each of the questions this bench raised. The Court has heard you. Is there anything further you wish to add before I rise?",
            "uncertainty": None,
            "questions_asked": ["Invite closing submissions"],
            "covered_issue_ids": covered,
        }

    return {
        "say": question["say"],
        "uncertainty": None,
        "questions_asked": questions_asked,
        "covered_issue_ids": covered,
    }


def demo_engine_label(ai_role: str) -> str:
    """Label describing the demo engine, used in the transcript header."""
    return f"{AI_ROLE_LABELS[ai_role]} · deterministic demo engine"


DEMO_ENGINE_DISCLOSURE = (
    "Demo mode is active: no AI credential is configured, so turns are composed by "
    "Benchroom's deterministic engine from the verified case material and from what "
    "you actually wrote. It is not a language model and its questions are drawn from "
    "a fixed set. Add an API key to enable live AI."
)

ROLE_DESCRIPTIONS = {
    "petitioner": "You open the case, carry the burden, and must satisfy the Court's questions.",
    "respondent": "You answer the case made against you and must expose its weakest link.",
    "prosecution": "You establish the offence, justify the sentence sought, and answer the defence on the law.",
    "defence": "You test the prosecution case, press the presumption of innocence, and resist the sentence sought.",
}
