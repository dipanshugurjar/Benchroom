"""Shared Jinja2 environment and page context.

Every page render flows through :func:`render`, so the header, footer, theme
bootstrap and platform status are only defined once. The context mirrors what the
Next.js root layout used to build in ``src/app/layout.tsx``.
"""

from __future__ import annotations

from datetime import datetime
from pathlib import Path
from typing import Any

from fastapi import Request
from fastapi.responses import HTMLResponse
from fastapi.templating import Jinja2Templates

from ..ai.provider import describe_provider
from ..auth.google import is_google_configured, using_fallback_secret
from ..auth.sessions import get_current_public_user
from ..domain import (
    AI_ROLE_LABELS,
    AI_ROLES,
    CASE_CATEGORIES,
    DEFAULT_PREFERENCES,
    DERIVED_CONTENT_NOTICE,
    DIFFICULTIES,
    DURATION_OPTIONS,
    LIVE_SIDE_LABELS,
    LIVE_SIDE_SHORT,
    LIVE_SIDES,
    MODE_LABELS,
    PRACTICE_MODES,
    PRACTICE_ROLES,
    ROLE_LABELS,
    SCORECARD_DISCLAIMER,
    SCORING_CRITERIA,
    SOURCE_NOTICE,
    format_clock,
    format_date,
    format_datetime,
    format_duration_words,
    difficulty_tone,
    initials,
    pluralise,
)
from ..legal.retrieval import corpus_stats
from ..storage import describe_storage
from .icons import icon

TEMPLATES_DIR = Path(__file__).resolve().parent / "templates"
STATIC_DIR = Path(__file__).resolve().parent / "static"

templates = Jinja2Templates(directory=str(TEMPLATES_DIR))

# Helpers exposed to every template.
templates.env.globals.update(
    {
        "icon": icon,
        "AI_ROLES": AI_ROLES,
        "AI_ROLE_LABELS": AI_ROLE_LABELS,
        "CASE_CATEGORIES": CASE_CATEGORIES,
        "DEFAULT_PREFERENCES": DEFAULT_PREFERENCES,
        "DERIVED_CONTENT_NOTICE": DERIVED_CONTENT_NOTICE,
        "DIFFICULTIES": DIFFICULTIES,
        "DURATION_OPTIONS": DURATION_OPTIONS,
        "LIVE_SIDES": LIVE_SIDES,
        "LIVE_SIDE_LABELS": LIVE_SIDE_LABELS,
        "LIVE_SIDE_SHORT": LIVE_SIDE_SHORT,
        "MODE_LABELS": MODE_LABELS,
        "PRACTICE_MODES": PRACTICE_MODES,
        "PRACTICE_ROLES": PRACTICE_ROLES,
        "ROLE_LABELS": ROLE_LABELS,
        "SCORECARD_DISCLAIMER": SCORECARD_DISCLAIMER,
        "SCORING_CRITERIA": SCORING_CRITERIA,
        "SOURCE_NOTICE": SOURCE_NOTICE,
    }
)
templates.env.filters.update(
    {
        "clock": format_clock,
        "date": format_date,
        "datetime": format_datetime,
        "duration_words": format_duration_words,
        "initials": initials,
        "pluralise": pluralise,
        "tone": difficulty_tone,
    }
)

THEME_BOOTSTRAP = (
    "(function(){try{var s=localStorage.getItem('benchroom-theme')||'system';"
    "var d=s==='dark'||(s==='system'&&window.matchMedia("
    "'(prefers-color-scheme: dark)').matches);"
    "document.documentElement.setAttribute('data-theme',d?'dark':'light');}"
    "catch(e){document.documentElement.setAttribute('data-theme','light');}})();"
)


def platform_status() -> dict[str, Any]:
    """The same status object ``GET /api/status`` returns."""
    provider = describe_provider()
    storage = describe_storage()
    return {
        "ai": {
            "engine": provider.engine,
            "label": provider.label,
            "model": provider.model,
            "explanation": provider.explanation,
        },
        "voice": {
            "engine": "browser",
            "label": "On-device browser speech (Web Speech API)",
            "supportsRecognition": True,
            "supportsSynthesis": True,
        },
        "storage": {"driver": storage["driver"], "label": storage["label"]},
        "auth": {
            "google": is_google_configured(),
            "email": True,
            "insecureSecret": using_fallback_secret(),
        },
        "corpus": corpus_stats(),
    }


def nav_path(request: Request) -> str:
    return request.url.path


def base_context(request: Request) -> dict[str, Any]:
    user = get_current_public_user(request)
    return {
        "request": request,
        "user": user,
        "status": platform_status(),
        "theme_bootstrap": THEME_BOOTSTRAP,
        "current_path": nav_path(request),
        "year": datetime.now().year,
    }


def render(
    request: Request, name: str, status_code: int = 200, **context: Any
) -> HTMLResponse:
    merged = {**base_context(request), **context}
    return templates.TemplateResponse(
        request=request, name=name, context=merged, status_code=status_code
    )
