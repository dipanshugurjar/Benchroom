"""JSON API routers, one module per area of the app.

Every router is mounted under ``/api`` by ``benchroom.main``. The paths mirror
the Next.js route handlers under ``src/app/api/**`` exactly, so the templates and
client scripts can be ported without rewiring any fetch calls.
"""

from . import (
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

__all__ = [
    "account",
    "auth",
    "bookmarks",
    "cases",
    "courtroom",
    "evaluate",
    "live",
    "sessions",
    "status",
]
