# Benchroom

**Practice the art of argument.**

Benchroom is a virtual moot court for Indian law students, advocates and legal
professionals. You argue a real, cited Indian judgment against an AI opponent —
as opposing counsel, before a presiding judge, or in a full bench simulation —
and receive a transparent scorecard built from your own transcript.

This repository is the actual application: **FastAPI + Jinja2** with Tailwind
CSS v4, a server-side AI provider abstraction, a retrieval (RAG) layer over a
verified case corpus, and a storage layer that runs on a local JSON file out of
the box or PostgreSQL when a database URL is supplied.

## Founder

Benchroom is founded by **Dipanshu Gurjar**, Founder & CEO — built for the youth
and for the upcoming lawyers to practise.

---

## Requirements

- **Python 3.9 or newer.**
- No database, no API keys and no mail provider are required to run the app.
  Without them it starts in **clearly labelled demo mode**.

## Getting started

```bash
python3 -m venv .venv
./.venv/bin/pip install -r requirements.txt
./.venv/bin/uvicorn benchroom.main:app --reload --port 8000
```

Open <http://localhost:8000>.

The pre-built stylesheet (`benchroom/web/static/app.css`) is committed, so the
app runs without any Node toolchain. It is a generated artifact; see
[Styles](#styles) to rebuild it after changing `src.css` or template classes.

Production:

```bash
./.venv/bin/uvicorn benchroom.main:app --host 0.0.0.0 --port 8000
```

Interactive API docs are served at <http://localhost:8000/api/docs>.

---

## Demo mode vs live mode

This is the single most important thing to understand about the deployment.

- **Every AI surface is labelled.** The courtroom header and the scorecard carry
  a `Live` or `Demo` badge at all times. Benchroom never presents simulated
  output as a live model response.
- **Live mode** activates automatically the moment a recognised provider API key
  is present in the server environment. Argument generation, judge questions,
  follow-ups and evaluation then run through that model.
- **Demo mode** is the deterministic engine in
  [`benchroom/ai/demo_engine.py`](benchroom/ai/demo_engine.py). It produces
  sample courtroom interactions and a rubric-based scorecard (provisions cited,
  reasoning connectives, factual anchoring, responses to challenges,
  signposting). It is honest about being a demonstration, and it still grounds
  claims in the verified case corpus.
- **Voice** uses the browser's on-device Web Speech API (recognition and
  synthesis). This works in Chromium-based browsers. Microphone audio is **not
  recorded, stored or transmitted** — only the resulting transcript text is used.

Check what a running deployment is actually using at any time:

```bash
curl http://localhost:8000/api/status
```

---

## Environment variables

Copy the example file and fill in only what you need:

```bash
cp .env.example .env.local
```

The server reads from the process environment. Export the values, or load
`.env.local` with your process manager / shell (`set -a; . ./.env.local; set +a`).

Everything is optional. Anything left blank is treated as "not configured" and
Benchroom degrades honestly rather than guessing.

### AI provider (choose at most one)

| Variable | Purpose | Default |
| --- | --- | --- |
| `AI_PROVIDER` | Force a provider: `openai` \| `groq` \| `anthropic` \| `auto`. Leave unset (or `auto`) to auto-detect. | `auto` |
| `OPENAI_API_KEY` | OpenAI key (or any OpenAI-compatible service). | — |
| `OPENAI_MODEL` | Model name. | `gpt-4o-mini` |
| `OPENAI_BASE_URL` | Point at any OpenAI-compatible endpoint. | `https://api.openai.com/v1` |
| `GROQ_API_KEY` | Groq key (OpenAI-compatible, low latency). | — |
| `GROQ_MODEL` | Model name. | `openai/gpt-oss-120b` |
| `ANTHROPIC_API_KEY` | Anthropic key (Messages API). | — |
| `ANTHROPIC_MODEL` | Model name. | `claude-3-5-sonnet-latest` |

Auto-detection priority when `AI_PROVIDER` is unset: OpenAI → Anthropic → Groq.
If `AI_PROVIDER` names a provider whose key is missing, Benchroom reports
`none` (demo mode) rather than silently choosing another.

**All provider keys are read on the server only** (in
[`benchroom/ai/provider.py`](benchroom/ai/provider.py)) and never reach the
browser bundle.

### Storage

| Variable | Purpose | Default |
| --- | --- | --- |
| `DATABASE_URL` | PostgreSQL connection string. When set, Benchroom persists to Postgres instead of a file. | — |
| `BENCHROOM_DATA_DIR` | Directory for the JSON file store. | `<project>/.data` |

- **Unset `DATABASE_URL`** → the JSON file store writes to
  `.data/benchroom.json`. Zero configuration; ideal for local use and single
  instance previews. **Note:** on ephemeral hosts (e.g. Vercel) this file does
  not persist between deployments — provide `DATABASE_URL` for durable storage.
- **Set `DATABASE_URL`** → rows are stored in a single `benchroom_docs` table
  (jsonb documents, created automatically on first use). Works with any Postgres,
  including Supabase/Neon. Append `?sslmode=require` to enable TLS.

### Auth

| Variable | Purpose | Default |
| --- | --- | --- |
| `AUTH_SECRET` | HMAC secret used to sign the Google OAuth `state` parameter. | Falls back to a built-in development secret (see below). |
| `BENCHROOM_AUTH_SECRET` | Alternative name for the same value. | — |

Email/password accounts work with **no configuration at all** — passwords are
hashed with scrypt (`hashlib.scrypt`) and sessions are opaque HttpOnly cookies.
`AUTH_SECRET` only matters once you enable Google sign-in; if it is left as the
development fallback, Google sign-in still works but logs a warning.

### Google sign-in (optional)

| Variable | Purpose |
| --- | --- |
| `GOOGLE_CLIENT_ID` | OAuth client ID. |
| `GOOGLE_CLIENT_SECRET` | OAuth client secret. |
| `GOOGLE_REDIRECT_URI` | Override the callback URL. Defaults to `<origin>/api/auth/google/callback`. |

Both `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` must be present for the
"Continue with Google" button to appear; otherwise it is hidden. In Google Cloud
Console, add an **Authorised redirect URI** matching
`https://<your-host>/api/auth/google/callback`.

### Password reset email (optional)

| Variable | Purpose |
| --- | --- |
| `RESEND_API_KEY` | Resend API key. |
| `SMTP_URL` | Alternative SMTP URL (`smtp://` or `smtps://`). |
| `EMAIL_FROM` | From address for reset emails. |

Delivery is attempted through Resend when `RESEND_API_KEY` is set, otherwise
through `SMTP_URL`. Delivery lives in
[`benchroom/auth/mail.py`](benchroom/auth/mail.py). With **no** provider
configured — or if delivery fails — the reset flow still works: the reset link
is returned in the API response and printed to the server log, and the UI says so
explicitly. On a successful send the link is not returned to the client.

---

## Case corpus & legal accuracy

The case library holds **twenty** landmark Indian judgments across **eleven**
categories. Each case carries a verified citation, an official source link, key
issues, provisions and both sides' arguments. Practice sessions are grounded in
this material via the retrieval layer in
[`benchroom/legal/retrieval.py`](benchroom/legal/retrieval.py).

Benchroom's legal-accuracy constraint is absolute: **it never invents citations,
judgments, statutory provisions or judicial quotations.** Material that cannot be
verified is labelled as such and excluded from scored sessions, and the demo
engine only cites from the verified corpus. See the in-app **Privacy & data**
page (`/privacy`) for the full statement.

---

## Scorecard, camera and data

- The scorecard is out of **100** across eight weighted criteria. A criterion the
  transcript does not support is marked **Not assessed** and excluded from the
  total, and the methodology on the results page states which were omitted and
  how the overall figure was calculated.
- Scores are **practice feedback only** — they are not a measure of competence.
- **Camera mode is optional** and off by default. It reports only observable
  behaviours with actual data (pace, pauses, looking away) and explicitly does
  not infer personality, honesty, emotion or competence. Sessions work fully
  without a camera.
- **Microphone audio and camera video are not recorded by default.** Sessions are
  stored only when you are signed in; guest sessions live in the browser tab and
  are discarded when it closes.
- Signed-in users can export or delete all of their data from `/account`.

---

## Project structure

```
benchroom/
  main.py              FastAPI app: mounts /static, the JSON API and the page routes
  config.py            Environment snapshot (Settings), read once at import time
  domain.py            Shared vocabulary: roles, modes, scoring criteria, formatters
  api/
    http.py            Response helpers (ok/fail/…), ApiError and its handler
    schemas.py         Pydantic request models (mirrors the old zod schemas)
    routers/           JSON API: status, cases, auth, account, bookmarks,
                       courtroom, evaluate, sessions, live
  web/
    routes.py          Page routes (home, cases, practice, courtroom, results,
                       dashboard, account, auth, privacy, live 1v1)
    shell.py           Jinja2 environment, filters and globals
    icons.py           Inline SVG icon set
    templates/         base layouts + pages/ and partials/ (Jinja2 macros in ui.html)
    static/            src.css + built app.css, app.js and the per-page client JS
  ai/                  provider abstraction, prompts, demo engine, evaluation, live judge
  legal/               case corpus access + retrieval (RAG)
  auth/                password hashing, sessions, Google OAuth, reset-email delivery
  storage/             Store interface, JSON + Postgres adapters, repo
  session/             Runtime (start/advance/finish) and guest handoff
  live/                Live 1v1 rooms, messages, signalling
  data/                cases.json — the verified case corpus
```

### The priority journey

Homepage → Case Library → Case Selection → Courtroom Setup → Live AI Argument →
Performance Scorecard → Dashboard.

Every visible button has a meaningful action; guests are handed off to the
results page through tab-scoped storage, while signed-in users get server-side
persistence with an ownership check.

---

## Styles

Tailwind CSS v4 is used CSS-first: `benchroom/web/static/src.css` imports
`tailwindcss`, declares the design tokens in `@theme`, and scans the Jinja
templates (`@source "../templates"`). The compiled output
`benchroom/web/static/app.css` is committed so the server needs no build step.

Rebuild it after changing `src.css` or template classes:

```bash
npx @tailwindcss/cli -i benchroom/web/static/src.css -o benchroom/web/static/app.css --minify
```

---

## Tech stack

- Python 3.9+ · FastAPI · Starlette · Jinja2 (server-rendered pages)
- Pydantic v2 for request validation (mirrors the old zod schemas)
- uvicorn ASGI server
- Tailwind CSS v4 (CSS-first theme, light/dark via `data-theme`)
- `httpx` for provider/Resend calls; `psycopg` for optional PostgreSQL persistence
- Scroll-reveal / parallax / hover "linger" effects in plain progressive-
  enhancement JavaScript — no client framework, no bundler
- Web Speech API for on-device voice; WebRTC with short-poll signalling for live
  1v1

## License

Private / unlicensed — © Benchroom, founded by Dipanshu Gurjar.
