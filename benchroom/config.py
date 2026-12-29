"""Environment configuration.

Every credential is read from the process environment only and never reaches a
template. Defaults are chosen so the app runs fully offline in development.
"""

from __future__ import annotations

import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent

# Signing secret for Google OAuth state. A development fallback keeps signatures
# stable across restarts; in production a real secret must be supplied.
_DEV_SECRET = "benchroom-development-secret-change-me"


def _env(name: str, default: str | None = None) -> str | None:
    value = os.environ.get(name)
    if value is None:
        return default
    value = value.strip()
    return value or default


class Settings:
    """Snapshot of the environment, read once at import time."""

    def __init__(self) -> None:
        self.env: str = _env("BENCHROOM_ENV", "development") or "development"
        self.is_production: bool = self.env == "production"

        # Storage
        self.database_url: str | None = _env("DATABASE_URL")
        self.data_dir: str = _env(
            "BENCHROOM_DATA_DIR", str(BASE_DIR / ".data")
        )  # type: ignore[assignment]

        # AI provider
        self.ai_provider: str = (_env("AI_PROVIDER", "auto") or "auto").lower()
        self.openai_api_key: str | None = _env("OPENAI_API_KEY")
        self.openai_base_url: str | None = _env("OPENAI_BASE_URL")
        self.openai_model: str | None = _env("OPENAI_MODEL")
        self.groq_api_key: str | None = _env("GROQ_API_KEY")
        self.groq_model: str | None = _env("GROQ_MODEL")
        self.anthropic_api_key: str | None = _env("ANTHROPIC_API_KEY")
        self.anthropic_model: str | None = _env("ANTHROPIC_MODEL")
        self.gemini_api_key: str | None = _env("GEMINI_API_KEY")
        self.gemini_model: str | None = _env("GEMINI_MODEL")
        self.openrouter_api_key: str | None = _env("OPENROUTER_API_KEY")
        self.openrouter_model: str | None = _env("OPENROUTER_MODEL")
        # Optional attribution headers OpenRouter uses for its dashboard.
        self.openrouter_site_url: str | None = _env("OPENROUTER_SITE_URL")
        self.openrouter_site_name: str | None = _env("OPENROUTER_SITE_NAME")

        # Google sign-in
        self.google_client_id: str | None = _env("GOOGLE_CLIENT_ID")
        self.google_client_secret: str | None = _env("GOOGLE_CLIENT_SECRET")
        self.google_redirect_uri: str | None = _env("GOOGLE_REDIRECT_URI")

        # Auth
        self.auth_secret: str | None = _env("AUTH_SECRET") or _env("BENCHROOM_AUTH_SECRET")

    @property
    def session_cookie(self) -> str:
        return "benchroom_session"

    def secret(self) -> str:
        return self.auth_secret or _DEV_SECRET

    def using_fallback_secret(self) -> bool:
        return not self.auth_secret

    def google_configured(self) -> bool:
        return bool(self.google_client_id and self.google_client_secret)


settings = Settings()
