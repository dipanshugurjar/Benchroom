"""``GET/POST /api/bookmarks`` — mirrors ``src/app/api/bookmarks/route.ts``."""

from __future__ import annotations

from fastapi import APIRouter, Request
from pydantic import BaseModel, Field

from ...auth.sessions import get_current_user
from ...data import get_case
from ...storage import repo
from ..http import bad_request, body, ok, server_error, unauthorized

router = APIRouter()


class BookmarkRequest(BaseModel):
    caseSlug: str = Field(min_length=1)
    bookmarked: bool


@router.get("/bookmarks")
async def list_bookmarks(request: Request):
    user = get_current_user(request)
    if not user:
        return unauthorized()

    try:
        bookmarks = repo.list_bookmarks(user["id"])
        results = []
        for b in bookmarks:
            c = get_case(b["caseSlug"])
            if not c:
                continue
            results.append(
                {
                    "slug": c["slug"],
                    "shortTitle": c["shortTitle"],
                    "citation": c["citation"],
                    "year": c["year"],
                    "primaryCategory": c["primaryCategory"],
                    "difficulty": c["difficulty"],
                    "summary": c["summary"],
                    "bookmarkedAt": b["createdAt"],
                }
            )
        return ok({"bookmarks": results})
    except Exception as err:  # noqa: BLE001
        return server_error(err, "bookmark list")


@router.post("/bookmarks")
async def write_bookmark(request: Request):
    user = get_current_user(request)
    if not user:
        return unauthorized()

    data = await body(request, BookmarkRequest)
    if not get_case(data.caseSlug):
        return bad_request("That case is not in the Benchroom library.")

    try:
        return ok(repo.set_bookmark(user["id"], data.caseSlug, data.bookmarked))
    except Exception as err:  # noqa: BLE001
        return server_error(err, "bookmark write")
