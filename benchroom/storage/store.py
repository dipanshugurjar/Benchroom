"""Benchroom storage layer.

A small document store with two interchangeable adapters:

  - ``JsonStore`` — zero-configuration local persistence in a single JSON file.
    The default, so the app runs fully offline in development.
  - ``PostgresStore`` — production storage using a ``jsonb`` document table,
    selected automatically when ``DATABASE_URL`` is set.

Repositories in ``repo.py`` are written against this interface only, so no
application code needs to know which adapter is active.
"""

from __future__ import annotations

import json
import os
import secrets
import tempfile
import threading
from pathlib import Path
from typing import Any, Callable, Iterable

from ..config import BASE_DIR, settings

COLLECTIONS = [
    "users",
    "auth_sessions",
    "password_resets",
    "bookmarks",
    "moot_sessions",
    "turns",
    "scorecards",
    "live_rooms",
    "live_messages",
]


def random_id(prefix: str) -> str:
    return f"{prefix}_{secrets.token_hex(12)}"


def _data_dir() -> Path:
    """Where the JSON store keeps its data.

    On a serverless host the deployment filesystem is read-only, but the system
    temp directory is writable for the lifetime of the instance, so the store
    falls back there. Set ``DATABASE_URL`` for durable, multi-instance storage.
    """
    override = os.environ.get("BENCHROOM_DATA_DIR")
    if override:
        return Path(override)
    if os.environ.get("VERCEL"):
        return Path(tempfile.gettempdir()) / "benchroom-data"
    return BASE_DIR / ".data"


DATA_FILE = _data_dir() / "benchroom.json"


class Store:
    driver: str = "json"

    def get(self, collection: str, doc_id: str) -> dict[str, Any] | None: ...
    def put(self, collection: str, doc: dict[str, Any]) -> dict[str, Any]: ...
    def remove(self, collection: str, doc_id: str) -> bool: ...
    def list(self, collection: str) -> list[dict[str, Any]]: ...
    def remove_where(self, collection: str, predicate: Callable[[dict], bool]) -> int: ...


class JsonStore(Store):
    driver = "json"

    def __init__(self, path: Path = DATA_FILE) -> None:
        self._path = path
        self._cache: dict[str, dict[str, dict[str, Any]]] | None = None
        self._lock = threading.RLock()

    def _load(self) -> dict[str, dict[str, dict[str, Any]]]:
        if self._cache is not None:
            return self._cache
        try:
            with self._path.open(encoding="utf-8") as fh:
                parsed = json.load(fh)
            self._cache = parsed if isinstance(parsed, dict) else {}
        except FileNotFoundError:
            self._cache = {}
        except (OSError, json.JSONDecodeError) as err:  # pragma: no cover - defensive
            print(f"[benchroom] could not read data file, starting empty: {err}")
            self._cache = {}
        return self._cache

    def _persist(self) -> None:
        snapshot = json.dumps(self._cache or {}, separators=(",", ":"))
        self._path.parent.mkdir(parents=True, exist_ok=True)
        tmp = self._path.with_suffix(f".{os.getpid()}.tmp")
        tmp.write_text(snapshot, encoding="utf-8")
        tmp.replace(self._path)

    def get(self, collection: str, doc_id: str) -> dict[str, Any] | None:
        with self._lock:
            return self._load().get(collection, {}).get(doc_id)

    def put(self, collection: str, doc: dict[str, Any]) -> dict[str, Any]:
        with self._lock:
            data = self._load()
            data.setdefault(collection, {})[doc["id"]] = doc
            self._persist()
            return doc

    def remove(self, collection: str, doc_id: str) -> bool:
        with self._lock:
            bucket = self._load().get(collection)
            if not bucket or doc_id not in bucket:
                return False
            del bucket[doc_id]
            self._persist()
            return True

    def list(self, collection: str) -> list[dict[str, Any]]:
        with self._lock:
            return list(self._load().get(collection, {}).values())

    def remove_where(self, collection: str, predicate: Callable[[dict], bool]) -> int:
        with self._lock:
            bucket = self._load().get(collection, {})
            doomed = [doc_id for doc_id, doc in bucket.items() if predicate(doc)]
            for doc_id in doomed:
                del bucket[doc_id]
            if doomed:
                self._persist()
            return len(doomed)


class PostgresStore(Store):
    driver = "postgres"

    def __init__(self, dsn: str) -> None:
        from psycopg_pool import ConnectionPool  # imported lazily

        self._pool = ConnectionPool(
            conninfo=dsn, min_size=1, max_size=5, open=True, kwargs={"autocommit": True}
        )
        self._migrate()

    def _migrate(self) -> None:
        with self._pool.connection() as conn:
            conn.execute(
                """
                create table if not exists benchroom_documents (
                  collection text not null,
                  id text not null,
                  data jsonb not null,
                  created_at timestamptz not null default now(),
                  updated_at timestamptz not null default now(),
                  primary key (collection, id)
                )
                """
            )
            conn.execute(
                "create index if not exists benchroom_documents_collection_idx "
                "on benchroom_documents (collection)"
            )

    def get(self, collection: str, doc_id: str) -> dict[str, Any] | None:
        with self._pool.connection() as conn:
            row = conn.execute(
                "select data from benchroom_documents where collection = %s and id = %s",
                (collection, doc_id),
            ).fetchone()
            return row[0] if row else None

    def put(self, collection: str, doc: dict[str, Any]) -> dict[str, Any]:
        with self._pool.connection() as conn:
            conn.execute(
                """
                insert into benchroom_documents (collection, id, data, updated_at)
                values (%s, %s, %s::jsonb, now())
                on conflict (collection, id)
                do update set data = excluded.data, updated_at = now()
                """,
                (collection, doc["id"], json.dumps(doc)),
            )
            return doc

    def remove(self, collection: str, doc_id: str) -> bool:
        with self._pool.connection() as conn:
            cur = conn.execute(
                "delete from benchroom_documents where collection = %s and id = %s",
                (collection, doc_id),
            )
            return cur.rowcount > 0

    def list(self, collection: str) -> list[dict[str, Any]]:
        with self._pool.connection() as conn:
            rows = conn.execute(
                "select data from benchroom_documents where collection = %s",
                (collection,),
            ).fetchall()
            return [r[0] for r in rows]

    def remove_where(self, collection: str, predicate: Callable[[dict], bool]) -> int:
        doomed = [d["id"] for d in self.list(collection) if predicate(d)]
        for doc_id in doomed:
            self.remove(collection, doc_id)
        return len(doomed)


_store: Store | None = None
_store_lock = threading.Lock()


def get_store() -> Store:
    global _store
    if _store is not None:
        return _store
    with _store_lock:
        if _store is not None:
            return _store
        url = (settings.database_url or "").strip()
        if url:
            try:
                _store = PostgresStore(url)
                return _store
            except Exception as err:  # pragma: no cover - defensive
                print(
                    "[benchroom] DATABASE_URL is set but the PostgreSQL pool could "
                    f"not be created; falling back to the JSON file store. {err}"
                )
        _store = JsonStore()
        return _store


def describe_storage() -> dict[str, str]:
    store = get_store()
    if store.driver == "postgres":
        return {"driver": "postgres", "label": "PostgreSQL"}
    return {"driver": "json", "label": f"Local file ({DATA_FILE})"}


def iter_collection(collection: str) -> Iterable[dict[str, Any]]:
    return get_store().list(collection)
