-- Benchroom PostgreSQL schema.
--
-- The application uses a small document store so that the same repositories
-- work against either adapter. Documents live in a single `jsonb` table which
-- the PostgresStore migrates automatically on first use. Running this file is
-- optional and only records the shape explicitly for operators.
--
--   psql "$DATABASE_URL" -f src/lib/db/schema.sql

create table if not exists benchroom_documents (
  collection text not null,
  id         text not null,
  data       jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (collection, id)
);

create index if not exists benchroom_documents_collection_idx
  on benchroom_documents (collection);

-- Frequently filtered jsonb paths. These keep the generated columns small while
-- making the common lookups (user by email, sessions by user) index-backed.
create index if not exists benchroom_documents_user_email_idx
  on benchroom_documents ((data ->> 'email'))
  where collection = 'users';

create index if not exists benchroom_documents_userid_idx
  on benchroom_documents ((data ->> 'userId'))
  where collection in ('moot_sessions', 'turns', 'scorecards', 'bookmarks');

create index if not exists benchroom_documents_sessionid_idx
  on benchroom_documents ((data ->> 'sessionId'))
  where collection in ('turns', 'scorecards');
