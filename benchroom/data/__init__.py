"""The Benchroom Indian case library.

The corpus is stored as JSON (`cases.json`) — a direct export of the original
TypeScript data — and loaded once at import. Selectors mirror `src/lib/cases.ts`.
"""

from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path
from typing import Any

from ..domain import CASE_CATEGORIES, DIFFICULTIES

_DATA_FILE = Path(__file__).resolve().parent / "cases.json"


@lru_cache(maxsize=1)
def _load() -> list[dict[str, Any]]:
    with _DATA_FILE.open(encoding="utf-8") as fh:
        return json.load(fh)


CASES: list[dict[str, Any]] = _load()
CASES_BY_SLUG: dict[str, dict[str, Any]] = {c["slug"]: c for c in CASES}


def get_case(slug: str) -> dict[str, Any] | None:
    return CASES_BY_SLUG.get(slug)


def require_case(slug: str) -> dict[str, Any]:
    found = CASES_BY_SLUG.get(slug)
    if not found:
        raise KeyError(f"Unknown case slug: {slug}")
    return found


def _haystack(c: dict[str, Any]) -> str:
    parts = [
        c.get("title", ""),
        c.get("shortTitle", ""),
        c.get("citation", ""),
        str(c.get("year", "")),
        c.get("primaryCategory", ""),
        " ".join(c.get("categories", [])),
        c.get("summary", ""),
        " ".join(c.get("tags", [])),
        " ".join(i.get("text", "") for i in c.get("issues", [])),
        " ".join(p.get("label", "") for p in c.get("provisions", [])),
        c.get("holding", ""),
    ]
    return " ".join(parts).lower()


def search_cases(
    *,
    query: str = "",
    categories: list[str] | None = None,
    difficulties: list[str] | None = None,
    year_from: int | None = None,
    year_to: int | None = None,
    sort: str = "relevance",
) -> list[dict[str, Any]]:
    terms = [t for t in query.strip().lower().split() if t]

    def matches(c: dict[str, Any]) -> bool:
        if categories:
            if not any(cat in c.get("categories", []) for cat in categories):
                return False
        if difficulties and c.get("difficulty") not in difficulties:
            return False
        if year_from is not None and c.get("year", 0) < year_from:
            return False
        if year_to is not None and c.get("year", 0) > year_to:
            return False
        if terms:
            hay = _haystack(c)
            if not all(t in hay for t in terms):
                return False
        return True

    out = [c for c in CASES if matches(c)]

    if sort == "year-desc":
        out.sort(key=lambda c: c.get("year", 0), reverse=True)
    elif sort == "year-asc":
        out.sort(key=lambda c: c.get("year", 0))
    elif sort == "title":
        out.sort(key=lambda c: c.get("shortTitle", "").lower())

    return out


def parse_categories(raw: str) -> list[str]:
    return [s.strip() for s in raw.split(",") if s.strip() in CASE_CATEGORIES]


def parse_difficulties(raw: str) -> list[str]:
    return [s.strip() for s in raw.split(",") if s.strip() in DIFFICULTIES]


def category_counts() -> dict[str, int]:
    counts: dict[str, int] = {}
    for c in CASES:
        for cat in c.get("categories", []):
            counts[cat] = counts.get(cat, 0) + 1
    return counts


def difficulty_counts() -> dict[str, int]:
    counts: dict[str, int] = {}
    for c in CASES:
        counts[c["difficulty"]] = counts.get(c["difficulty"], 0) + 1
    return counts


def all_tags() -> list[str]:
    tags: set[str] = set()
    for c in CASES:
        tags.update(c.get("tags", []))
    return sorted(tags)
