"""``GET /api/status`` — what this instance is actually wired to.

Mirrors ``src/app/api/status/route.ts``. The interface uses this to label live
versus demo behaviour honestly and to warn about configuration that must be
completed before production.
"""

from __future__ import annotations

from fastapi import APIRouter

from ...ai.provider import describe_provider
from ...auth.google import is_google_configured, using_fallback_secret
from ...legal.retrieval import corpus_stats
from ...storage import describe_storage
from ..http import ok

router = APIRouter()


@router.get("/status")
async def status():
    provider = describe_provider()
    storage = describe_storage()
    stats = corpus_stats()

    return ok(
        {
            "ai": {
                "engine": provider.engine,
                "label": provider.label,
                "model": provider.model,
                "explanation": provider.explanation,
            },
            "voice": {
                # Browser speech synthesis and the Web Speech API are used
                # directly, so live voice needs no server-side credential.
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
            "corpus": stats,
        }
    )
