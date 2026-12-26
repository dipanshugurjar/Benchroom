"""Small helpers for JSON endpoints.

Every error carries a message safe to show the user — no stack traces, no
internal detail, no provider secrets. Mirrors `src/lib/api/http.ts`.
"""

from __future__ import annotations

import json
from typing import Any, TypeVar

from fastapi import Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ValidationError

T = TypeVar("T", bound=BaseModel)


class ApiError(Exception):
    def __init__(self, status_code: int, message: str, extra: dict[str, Any] | None = None):
        super().__init__(message)
        self.status_code = status_code
        self.message = message
        self.extra = extra or {}


def ok(data: Any, status_code: int = 200) -> JSONResponse:
    return JSONResponse(data, status_code=status_code)


def fail(status_code: int, message: str, extra: dict[str, Any] | None = None) -> JSONResponse:
    return JSONResponse({"error": message, **(extra or {})}, status_code=status_code)


def bad_request(message: str, extra: dict[str, Any] | None = None) -> JSONResponse:
    return fail(400, message, extra)


def unauthorized(message: str = "You need to be signed in to do that.") -> JSONResponse:
    return fail(401, message)


def forbidden(message: str = "You do not have access to that.") -> JSONResponse:
    return fail(403, message)


def not_found(message: str = "Not found.") -> JSONResponse:
    return fail(404, message)


def server_error(err: Exception, context: str) -> JSONResponse:
    print(f"[benchroom] {context}: {err}")
    return fail(500, "Something went wrong on our side. Please try again.")


async def read_json(request: Request) -> dict[str, Any]:
    """Reads a JSON object body, raising ApiError(400) when it is unparseable."""
    try:
        raw = await request.body()
        if not raw:
            return {}
        parsed = json.loads(raw)
    except (json.JSONDecodeError, UnicodeDecodeError):
        raise ApiError(400, "The request body was not valid JSON.")
    if not isinstance(parsed, dict):
        raise ApiError(400, "The request body must be a JSON object.")
    return parsed


def _clean_message(raw: str) -> str:
    return raw.replace("Value error, ", "").strip()


async def body(request: Request, model: type[T]) -> T:
    """Reads and validates a JSON body, raising ApiError(400) on any problem."""
    raw = await read_json(request)
    try:
        return model.model_validate(raw)
    except ValidationError as exc:
        errors = exc.errors()
        first = errors[0] if errors else {}
        issues = [
            {
                "path": ".".join(str(p) for p in err.get("loc", ())),
                "message": _clean_message(str(err.get("msg", ""))),
            }
            for err in errors
        ]
        message = issues[0]["message"] if issues else "The request was not valid."
        if not message:
            message = "The request was not valid."
        raise ApiError(400, message, {"issues": issues})


def request_origin(request: Request) -> str:
    proto = (request.headers.get("x-forwarded-proto") or "").split(",")[0].strip()
    host = (
        (request.headers.get("x-forwarded-host") or "").split(",")[0].strip()
        or request.headers.get("host")
        or "localhost:8000"
    )
    return f"{proto or 'http'}://{host}"
