"""Domain constants, labels and small formatting helpers.

Mirrors `src/lib/types.ts` and `src/lib/utils.ts` from the TypeScript original.
"""

from __future__ import annotations

from datetime import datetime, timezone

CASE_CATEGORIES = [
    "Constitutional Law",
    "Criminal Law",
    "Civil Law",
    "Contract Law",
    "Family Law",
    "Corporate Law",
    "Administrative Law",
    "Human Rights",
    "Intellectual Property Law",
    "Labour Law",
    "Environmental Law",
]

DIFFICULTIES = ["Beginner", "Intermediate", "Advanced", "Senior Counsel"]

PRACTICE_ROLES = ["petitioner", "respondent", "prosecution", "defence"]

AI_ROLES = ["opposing-counsel", "presiding-judge", "judicial-bench", "full-courtroom"]

PRACTICE_MODES = ["text", "voice", "voice-camera"]

DURATION_OPTIONS = [5, 10, 15, 30, 0]

ROLE_LABELS = {
    "petitioner": "Petitioner / Appellant",
    "respondent": "Respondent",
    "prosecution": "Counsel for Prosecution",
    "defence": "Counsel for Defence",
}

AI_ROLE_LABELS = {
    "opposing-counsel": "Opposing Counsel",
    "presiding-judge": "Presiding Judge",
    "judicial-bench": "Judicial Bench",
    "full-courtroom": "Full Courtroom Simulation",
}

MODE_LABELS = {
    "text": "Text Chat",
    "voice": "Live Voice",
    "voice-camera": "Voice with Camera",
}

DERIVED_CONTENT_NOTICE = (
    "Labelled Practice framing: derived from the questions before the court for "
    "mooting purposes. It is not the reported submissions of counsel."
)

SOURCE_NOTICE = (
    "Legal content on Benchroom is transcribed from the sources listed on each "
    "case. No judicial quotation is reproduced unless the source was retrieved."
)

SCORING_CRITERIA = [
    {"key": "legal-knowledge", "label": "Legal Knowledge", "max": 20},
    {"key": "legal-reasoning", "label": "Legal Reasoning", "max": 20},
    {"key": "application-of-facts", "label": "Application of Facts", "max": 15},
    {"key": "counterarguments", "label": "Counterarguments", "max": 15},
    {"key": "advocacy-clarity", "label": "Advocacy and Clarity", "max": 10},
    {"key": "structure", "label": "Structure of Arguments", "max": 10},
    {"key": "courtroom-communication", "label": "Courtroom Communication", "max": 5},
    {"key": "time-management", "label": "Time Management", "max": 5},
]

SCORECARD_DISCLAIMER = (
    "These scores are practice feedback produced by Benchroom. They are not "
    "official competition results, they carry no legal weight, and they are not "
    "a substitute for assessment by a coach or a moot court panel."
)

DEFAULT_PREFERENCES = {
    "theme": "system",
    "hideJudgmentWhilePractising": True,
    "defaultDifficulty": "Intermediate",
    "defaultMode": "text",
    "defaultAiRole": "opposing-counsel",
}

LIVE_SIDES = ["petitioner", "respondent"]
LIVE_SIDE_LABELS = {
    "petitioner": "Petitioner / Appellant",
    "respondent": "Respondent",
}
LIVE_SIDE_SHORT = {"petitioner": "Petitioner", "respondent": "Respondent"}


def now_iso() -> str:
    """UTC timestamp in the same ISO shape the TypeScript app produced."""
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def parse_iso(value: str | None) -> datetime | None:
    if not value:
        return None
    try:
        return datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError:
        return None


def clamp(n: float, low: float, high: float) -> float:
    return min(high, max(low, n))


def count_words(text: str) -> int:
    return len([w for w in text.split() if w])


def percent(value: float, total: float) -> int:
    if total <= 0:
        return 0
    return round((value / total) * 100)


def initials(name: str) -> str:
    parts = [p for p in name.split() if p]
    return "".join(p[0].upper() for p in parts[:2])


def format_date(iso: str | None) -> str:
    dt = parse_iso(iso)
    if not dt:
        return "—"
    return f"{dt.day} {dt.strftime('%b')} {dt.year}"


def format_datetime(iso: str | None) -> str:
    dt = parse_iso(iso)
    if not dt:
        return "—"
    return f"{dt.day} {dt.strftime('%b')} {dt.year}, {dt.strftime('%H:%M')}"


def format_clock(total_seconds: float) -> str:
    s = max(0, int(total_seconds))
    h = s // 3600
    m = (s % 3600) // 60
    sec = s % 60
    if h > 0:
        return f"{h}:{m:02d}:{sec:02d}"
    return f"{m:02d}:{sec:02d}"


def format_duration_words(total_seconds: float) -> str:
    s = max(0, int(total_seconds))
    if s < 60:
        return f"{s}s"
    m = round(s / 60)
    if m < 60:
        return f"{m} min"
    h = m // 60
    rem = m % 60
    return f"{h}h {rem}m" if rem else f"{h}h"


def pluralise(n: int, singular: str, plural: str | None = None) -> str:
    return f"{n} {singular if n == 1 else (plural or singular + 's')}"


def difficulty_tone(difficulty: str) -> str:
    return {
        "Beginner": "positive",
        "Advanced": "caution",
        "Senior Counsel": "accent",
    }.get(difficulty, "neutral")


def safe_internal_path(value: str | None, fallback: str = "/dashboard") -> str:
    if not value or not value.startswith("/") or value.startswith("//"):
        return fallback
    return value
