"""AI provider abstraction.

Credentials are read from the server environment only and never reach the
browser. Two wire formats are supported:

 - OpenAI-compatible chat completions (OpenAI, Groq, or any OPENAI_BASE_URL)
 - Anthropic Messages API

When no key is configured `get_provider()` reports `kind: "none"` and the
application falls back to the labelled demo engine in `demo_engine.py`.
Benchroom never presents demo output as a live model response.

Mirrors `src/lib/ai/provider.ts`.
"""

from __future__ import annotations

import json
import re
from dataclasses import dataclass
from typing import Any, Literal, Optional

import httpx

from ..config import settings

ProviderKind = Literal["openai", "groq", "anthropic", "none"]


@dataclass
class ProviderInfo:
    kind: ProviderKind
    model: str
    # Human readable label used in the UI badge.
    label: str
    configured: bool


@dataclass
class ProviderStatus:
    kind: ProviderKind
    label: str
    model: str
    # What the courtroom will actually use right now.
    engine: Literal["live", "demo"]
    explanation: str


@dataclass
class CompletionResult:
    text: str
    model: str
    usage: Optional[dict[str, Any]] = None


class ProviderError(Exception):
    def __init__(self, message: str, status: int = 500) -> None:
        super().__init__(message)
        self.name = "ProviderError"
        self.status = status


OPENAI_DEFAULT = "gpt-4o-mini"
GROQ_DEFAULT = "openai/gpt-oss-120b"
ANTHROPIC_DEFAULT = "claude-3-5-sonnet-latest"


def _pick(explicit: Optional[str], fallback: str) -> str:
    return (explicit.strip() if explicit and explicit.strip() else "") or fallback


def get_provider() -> ProviderInfo:
    requested = (settings.ai_provider or "auto").strip().lower()
    has_openai = bool(settings.openai_api_key and settings.openai_api_key.strip())
    has_groq = bool(settings.groq_api_key and settings.groq_api_key.strip())
    has_anthropic = bool(settings.anthropic_api_key and settings.anthropic_api_key.strip())

    def choose() -> ProviderKind:
        if requested == "openai" and has_openai:
            return "openai"
        if requested == "groq" and has_groq:
            return "groq"
        if requested == "anthropic" and has_anthropic:
            return "anthropic"
        if requested != "auto":
            # Explicit choice without credentials: report honestly rather than guess.
            if requested in ("openai", "groq", "anthropic"):
                return "none"
        if has_openai:
            return "openai"
        if has_anthropic:
            return "anthropic"
        if has_groq:
            return "groq"
        return "none"

    kind = choose()

    if kind == "openai":
        return ProviderInfo(
            kind=kind,
            model=_pick(settings.openai_model, OPENAI_DEFAULT),
            label="OpenAI",
            configured=True,
        )
    if kind == "groq":
        return ProviderInfo(
            kind=kind,
            model=_pick(settings.groq_model, GROQ_DEFAULT),
            label="Groq",
            configured=True,
        )
    if kind == "anthropic":
        return ProviderInfo(
            kind=kind,
            model=_pick(settings.anthropic_model, ANTHROPIC_DEFAULT),
            label="Anthropic",
            configured=True,
        )
    return ProviderInfo(
        kind="none",
        model="deterministic-demo-engine",
        label="Demo mode",
        configured=False,
    )


def describe_provider() -> ProviderStatus:
    p = get_provider()
    if not p.configured:
        return ProviderStatus(
            kind="none",
            label=p.label,
            model=p.model,
            engine="demo",
            explanation=(
                "No AI credential is configured, so Benchroom is running its "
                "deterministic demo engine. The engine is grounded in the same "
                "verified case material but it is not a language model and it says "
                "so on every screen."
            ),
        )
    return ProviderStatus(
        kind=p.kind,
        label=p.label,
        model=p.model,
        engine="live",
        explanation=(
            f"Requests are sent from the server to {p.label} using {p.model}. "
            "Retrieved case material is supplied with every turn so answers stay "
            "grounded in the verified corpus."
        ),
    )


TIMEOUT_SECONDS = 45.0


def _summarise(raw: str) -> str:
    trimmed = raw[:400]
    try:
        parsed = json.loads(raw)
        message = (parsed or {}).get("error", {}).get("message") if isinstance(parsed, dict) else None
        if message:
            return message
    except Exception:
        # not JSON
        pass
    return trimmed


async def _post(url: str, *, headers: dict[str, str], body: dict[str, Any]) -> httpx.Response:
    async with httpx.AsyncClient(timeout=TIMEOUT_SECONDS) as client:
        return await client.post(url, headers=headers, json=body)


async def _call_openai_compatible(
    provider: ProviderInfo,
    *,
    system: str,
    messages: list[dict[str, Any]],
    temperature: float,
    max_tokens: int,
    json_mode: bool,
) -> CompletionResult:
    base_url = (
        "https://api.groq.com/openai/v1"
        if provider.kind == "groq"
        else ((settings.openai_base_url or "").strip() or "https://api.openai.com/v1")
    )

    api_key = (
        (settings.groq_api_key or "").strip()
        if provider.kind == "groq"
        else (settings.openai_api_key or "").strip()
    )

    body: dict[str, Any] = {
        "model": provider.model,
        "temperature": temperature,
        "max_tokens": max_tokens,
        "messages": [
            {"role": "system", "content": system},
            *messages,
        ],
    }
    if json_mode:
        body["response_format"] = {"type": "json_object"}

    res = await _post(
        f"{base_url}/chat/completions",
        headers={
            "Content-Type": "application/json",
            "Authorization": f"Bearer {api_key}",
        },
        body=body,
    )

    if res.status_code >= 400:
        detail = res.text or ""
        raise ProviderError(
            f"{provider.label} returned {res.status_code}. {_summarise(detail)}",
            res.status_code,
        )

    data = res.json()
    choices = data.get("choices") or []
    content = choices[0].get("message", {}).get("content") if choices else None
    text = content.strip() if isinstance(content, str) else None
    if not text:
        raise ProviderError(f"{provider.label} returned an empty response.", 502)

    usage = data.get("usage") or {}
    return CompletionResult(
        text=text,
        model=provider.model,
        usage={
            "prompt_tokens": usage.get("prompt_tokens"),
            "completion_tokens": usage.get("completion_tokens"),
        },
    )


async def _call_anthropic(
    provider: ProviderInfo,
    *,
    system: str,
    messages: list[dict[str, Any]],
    temperature: float,
    max_tokens: int,
    json_mode: bool,
) -> CompletionResult:
    res = await _post(
        "https://api.anthropic.com/v1/messages",
        headers={
            "Content-Type": "application/json",
            "x-api-key": (settings.anthropic_api_key or "").strip(),
            "anthropic-version": "2023-06-01",
        },
        body={
            "model": provider.model,
            "max_tokens": max_tokens,
            "temperature": temperature,
            "system": system,
            "messages": [{"role": m.get("role"), "content": m.get("content")} for m in messages],
        },
    )

    if res.status_code >= 400:
        detail = res.text or ""
        raise ProviderError(
            f"{provider.label} returned {res.status_code}. {_summarise(detail)}",
            res.status_code,
        )

    data = res.json()
    content = data.get("content") or []
    text = "".join(
        (c.get("text") or "") for c in content if c.get("type") == "text"
    ).strip()
    if not text:
        raise ProviderError(f"{provider.label} returned an empty response.", 502)

    usage = data.get("usage") or {}
    return CompletionResult(
        text=text,
        model=provider.model,
        usage={
            "prompt_tokens": usage.get("input_tokens"),
            "completion_tokens": usage.get("output_tokens"),
        },
    )


async def complete_chat(
    *,
    system: str,
    messages: list[dict[str, Any]],
    temperature: float = 0.4,
    max_tokens: int = 900,
    json_mode: bool = False,
) -> CompletionResult:
    """Calls the configured provider. Raises if none is configured."""
    provider = get_provider()
    if not provider.configured:
        raise ProviderError("No AI provider is configured.", 503)
    if provider.kind == "anthropic":
        return await _call_anthropic(
            provider,
            system=system,
            messages=messages,
            temperature=temperature,
            max_tokens=max_tokens,
            json_mode=json_mode,
        )
    return await _call_openai_compatible(
        provider,
        system=system,
        messages=messages,
        temperature=temperature,
        max_tokens=max_tokens,
        json_mode=json_mode,
    )


_FENCED_RE = re.compile(r"```(?:json)?\s*([\s\S]*?)```", re.IGNORECASE)


def parse_json_object(text: str) -> Optional[dict[str, Any]]:
    """Extracts the first JSON object from a model response."""
    match = _FENCED_RE.search(text)
    candidate = match.group(1) if match else text
    start = candidate.find("{")
    end = candidate.rfind("}")
    if start == -1 or end == -1 or end <= start:
        return None
    try:
        return json.loads(candidate[start : end + 1])
    except Exception:
        return None
