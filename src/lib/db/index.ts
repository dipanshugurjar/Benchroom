import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { Pool } from "pg";

/**
 * Benchroom storage layer.
 *
 * A small document store with two interchangeable adapters:
 *
 *  - JsonStore — zero-configuration local persistence in a single JSON file.
 *    This is the default so the app runs fully offline in development.
 *  - PostgresStore — production storage using a `jsonb` document table. It is
 *    selected automatically when DATABASE_URL is set.
 *
 * Repositories in `repo.ts` are written against this interface only, so no
 * application code needs to know which adapter is active. Schema for the
 * Postgres adapter lives in `schema.sql`.
 */

export type Collection =
  | "users"
  | "auth_sessions"
  | "password_resets"
  | "bookmarks"
  | "moot_sessions"
  | "turns"
  | "scorecards"
  | "live_rooms"
  | "live_messages";

export const COLLECTIONS: Collection[] = [
  "users",
  "auth_sessions",
  "password_resets",
  "bookmarks",
  "moot_sessions",
  "turns",
  "scorecards",
  "live_rooms",
  "live_messages",
];

/** Every stored document is addressable by a string identifier. */
export interface Identifiable {
  id: string;
}

export type StoredDoc = Record<string, unknown> & Identifiable;

export interface Store {
  readonly driver: "json" | "postgres";
  get<T extends Identifiable>(collection: Collection, id: string): Promise<T | null>;
  put<T extends Identifiable>(collection: Collection, doc: T): Promise<T>;
  remove(collection: Collection, id: string): Promise<boolean>;
  list<T extends Identifiable>(collection: Collection): Promise<T[]>;
  /** Removes every document matching the predicate. Returns the count removed. */
  removeWhere(
    collection: Collection,
    predicate: (doc: StoredDoc) => boolean,
  ): Promise<number>;
}

/* ------------------------------------------------------------------ */
/* JSON file adapter                                                   */
/* ------------------------------------------------------------------ */

type JsonShape = Record<string, Record<string, unknown>>;

/**
 * Where the JSON file store keeps its data. On a serverless host (Vercel) the
 * deployment filesystem is read-only, but `/tmp` is writable for the lifetime
 * of the instance, so the store falls back there instead of crashing on the
 * first write. Set DATABASE_URL for durable, multi-instance storage.
 */
const DATA_DIR =
  process.env.BENCHROOM_DATA_DIR ??
  (process.env.VERCEL
    ? path.join(os.tmpdir(), "benchroom-data")
    : path.join(process.cwd(), ".data"));
const DATA_FILE = path.join(DATA_DIR, "benchroom.json");

class JsonStore implements Store {
  readonly driver = "json" as const;
  private cache: JsonShape | null = null;
  private loading: Promise<JsonShape> | null = null;
  private queue: Promise<void> = Promise.resolve();

  private async load(): Promise<JsonShape> {
    if (this.cache) return this.cache;
    if (this.loading) return this.loading;

    this.loading = (async () => {
      const empty: JsonShape = {};
      try {
        const raw = await fs.readFile(DATA_FILE, "utf8");
        const parsed = JSON.parse(raw) as JsonShape;
        this.cache = parsed ?? empty;
      } catch (err) {
        const code = (err as NodeJS.ErrnoException).code;
        if (code !== "ENOENT") {
          console.error("[benchroom] could not read data file, starting empty", err);
        }
        this.cache = empty;
      }
      return this.cache;
    })();

    const result = await this.loading;
    this.loading = null;
    return result;
  }

  private async persist() {
    const snapshot = JSON.stringify(this.cache ?? {}, null, 0);
    this.queue = this.queue.then(async () => {
      await fs.mkdir(DATA_DIR, { recursive: true });
      const tmp = `${DATA_FILE}.${process.pid}.tmp`;
      await fs.writeFile(tmp, snapshot, "utf8");
      await fs.rename(tmp, DATA_FILE);
    });
    await this.queue;
  }

  async get<T extends Identifiable>(collection: Collection, id: string) {
    const data = await this.load();
    return (data[collection]?.[id] as T | undefined) ?? null;
  }

  async put<T extends Identifiable>(collection: Collection, doc: T) {
    const data = await this.load();
    data[collection] = data[collection] ?? {};
    data[collection][doc.id] = doc;
    await this.persist();
    return doc;
  }

  async remove(collection: Collection, id: string) {
    const data = await this.load();
    if (!data[collection]?.[id]) return false;
    delete data[collection][id];
    await this.persist();
    return true;
  }

  async list<T extends Identifiable>(collection: Collection) {
    const data = await this.load();
    return Object.values(data[collection] ?? {}) as T[];
  }

  async removeWhere(
    collection: Collection,
    predicate: (doc: StoredDoc) => boolean,
  ) {
    const data = await this.load();
    const bucket = data[collection] ?? {};
    let removed = 0;
    for (const [id, doc] of Object.entries(bucket)) {
      if (predicate(doc as StoredDoc)) {
        delete bucket[id];
        removed += 1;
      }
    }
    if (removed) await this.persist();
    return removed;
  }
}

/* ------------------------------------------------------------------ */
/* Postgres adapter                                                    */
/* ------------------------------------------------------------------ */

interface PgQueryable {
  query: (text: string, values?: unknown[]) => Promise<{ rows: unknown[] }>;
}

class PostgresStore implements Store {
  readonly driver = "postgres" as const;
  private pool: PgQueryable;
  private ready: Promise<void>;

  constructor(pool: PgQueryable) {
    this.pool = pool;
    this.ready = this.migrate();
  }

  private async migrate() {
    await this.pool.query(`
      create table if not exists benchroom_documents (
        collection text not null,
        id text not null,
        data jsonb not null,
        created_at timestamptz not null default now(),
        updated_at timestamptz not null default now(),
        primary key (collection, id)
      )
    `);
    await this.pool.query(
      `create index if not exists benchroom_documents_collection_idx on benchroom_documents (collection)`,
    );
  }

  async get<T extends Identifiable>(collection: Collection, id: string) {
    await this.ready;
    const res = await this.pool.query(
      `select data from benchroom_documents where collection = $1 and id = $2`,
      [collection, id],
    );
    const row = res.rows[0] as { data: T } | undefined;
    return row?.data ?? null;
  }

  async put<T extends Identifiable>(collection: Collection, doc: T) {
    await this.ready;
    await this.pool.query(
      `insert into benchroom_documents (collection, id, data, updated_at)
       values ($1, $2, $3::jsonb, now())
       on conflict (collection, id)
       do update set data = excluded.data, updated_at = now()`,
      [collection, doc.id, JSON.stringify(doc)],
    );
    return doc;
  }

  async remove(collection: Collection, id: string) {
    await this.ready;
    const res = await this.pool.query(
      `delete from benchroom_documents where collection = $1 and id = $2 returning id`,
      [collection, id],
    );
    return res.rows.length > 0;
  }

  async list<T extends Identifiable>(collection: Collection) {
    await this.ready;
    const res = await this.pool.query(
      `select data from benchroom_documents where collection = $1`,
      [collection],
    );
    return res.rows.map((r) => (r as { data: T }).data);
  }

  async removeWhere(
    collection: Collection,
    predicate: (doc: StoredDoc) => boolean,
  ) {
    const docs = await this.list<Identifiable>(collection);
    const ids = docs.filter((d) => predicate(d as unknown as StoredDoc)).map((d) => d.id);
    for (const id of ids) await this.remove(collection, id);
    return ids.length;
  }
}

/* ------------------------------------------------------------------ */
/* Singleton                                                           */
/* ------------------------------------------------------------------ */

const globalRef = globalThis as unknown as { __benchroomStore?: Store };

export function getStore(): Store {
  if (globalRef.__benchroomStore) return globalRef.__benchroomStore;

  const url = process.env.DATABASE_URL?.trim();
  if (url) {
    try {
      const pool = new Pool({
        connectionString: url,
        max: 5,
        ssl: url.includes("sslmode=require") ? { rejectUnauthorized: false } : undefined,
      });
      globalRef.__benchroomStore = new PostgresStore(pool);
      return globalRef.__benchroomStore;
    } catch (err) {
      console.error(
        "[benchroom] DATABASE_URL is set but the PostgreSQL pool could not be created; falling back to the JSON file store.",
        err,
      );
    }
  }

  globalRef.__benchroomStore = new JsonStore();
  return globalRef.__benchroomStore;
}

export function describeStorage() {
  const store = getStore();
  return store.driver === "postgres"
    ? { driver: "postgres" as const, label: "PostgreSQL" }
    : { driver: "json" as const, label: `Local file (${DATA_FILE})` };
}

export function randomId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(12).toString("hex")}`;
}
