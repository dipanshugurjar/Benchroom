"""``GET /api/cases`` — search endpoint for the case library.

Mirrors ``src/app/api/cases/route.ts``; the filters mirror the UI controls.
"""

from __future__ import annotations

from fastapi import APIRouter, Request

from ...data import (
    category_counts,
    difficulty_counts,
    parse_categories,
    parse_difficulties,
    search_cases,
)
from ..http import ok

router = APIRouter()

_SORTS = ("relevance", "year-desc", "year-asc", "title")


@router.get("/cases")
async def list_cases(request: Request):
    params = request.query_params
    query = params.get("q", "") or ""
    raw_sort = params.get("sort", "relevance") or "relevance"
    categories = parse_categories(params.get("category", "") or "")
    difficulties = parse_difficulties(params.get("difficulty", "") or "")
    sort = raw_sort if raw_sort in _SORTS else "relevance"

    results = search_cases(
        query=query,
        categories=categories,
        difficulties=difficulties,
        sort=sort,
    )

    return ok(
        {
            "total": len(results),
            "results": [
                {
                    "slug": c["slug"],
                    "title": c["title"],
                    "shortTitle": c["shortTitle"],
                    "citation": c["citation"],
                    "year": c["year"],
                    "court": c["court"],
                    "primaryCategory": c["primaryCategory"],
                    "categories": c["categories"],
                    "difficulty": c["difficulty"],
                    "summary": c["summary"],
                    "issues": [i["text"] for i in c["issues"]],
                    "estimatedMinutes": c["estimatedMinutes"],
                    "verification": c["verification"],
                    "tags": c["tags"],
                }
                for c in results
            ],
            "facets": {
                "categories": category_counts(),
                "difficulties": difficulty_counts(),
            },
        }
    )
