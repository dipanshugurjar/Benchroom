"""Benchroom — FastAPI application entry point.

Python port of the Next.js App Router app. Two surfaces are served from one
process:

 - ``/api/**``  — the JSON API (see :mod:`benchroom.api.routers`)
 - everything else — server-rendered Jinja2 pages (see :mod:`benchroom.web`)

Run it with:

    ./.venv/bin/uvicorn benchroom.main:app --reload --port 8000
"""

from __future__ import annotations

from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

from .api.http import ApiError
from .api.routers import (
    account,
    auth,
    bookmarks,
    cases,
    courtroom,
    evaluate,
    live,
    sessions,
    status,
)
from .config import settings
from .web import routes as web_routes

WEB_DIR = Path(__file__).resolve().parent / "web"
STATIC_DIR = WEB_DIR / "static"

app = FastAPI(
    title="Benchroom",
    description="Moot-court practice for Indian law.",
    docs_url="/api/docs",
    openapi_url="/api/openapi.json",
)


@app.exception_handler(ApiError)
async def _api_error_handler(_request: Request, exc: ApiError) -> JSONResponse:
    """Turns any raised ApiError into the same JSON shape the routes return."""
    return JSONResponse(
        {"error": exc.message, **exc.extra},
        status_code=exc.status_code,
    )


# --------------------------------------------------------------------------
# JSON API
# --------------------------------------------------------------------------

for _module in (status, cases, auth, account, bookmarks, courtroom, evaluate, sessions, live):
    app.include_router(_module.router, prefix="/api")


# --------------------------------------------------------------------------
# Static assets and pages
# --------------------------------------------------------------------------

app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")
app.include_router(web_routes.router)


@app.get("/healthz")
async def healthz() -> dict:
    return {"ok": True, "env": settings.env}
