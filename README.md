# SolanaScope

**Search Solana tokens by behavior, then inspect the evidence behind every match.**

[![SolanaScope demo: search by behavior, check why a pool matched and inspect its chart](docs/demo/solana-scope-launch.webp)](https://github.com/NIkOS-0/SolanaScope/releases/download/demo-video/solana-scope-launch.mp4)

[Download the launch film with sound (MP4, 34 seconds, 1080p60)](https://github.com/NIkOS-0/SolanaScope/releases/download/demo-video/solana-scope-launch.mp4)

SolanaScope is a multi-user research web app for on-chain analysts and crypto writers. You describe what a
token should be doing in plain English ("tokens where 1h volume tripled but price barely moved, liquidity
above $50k"); an LLM data agent compiles that into a validated query DSL for our open-source engine
[`sol-core`](https://github.com/NIkOS-0/sol-core); the engine ranks Solana pools and explains every number.
Then you can open any match and inspect the pool with a live candlestick chart.

> Built for the CoinGecko × Superteam **Long Tail** hackathon — track **Analytics, Data & Media**.

## Quick start for judges

1. [Open SolanaScope](https://solana-scope.45-80-208-88.sslip.io/app/). Choose **Create account**, confirm your email, then sign in. You don't need a wallet or your own API keys.
2. Choose the example “Find a pool newer than 300 hours with liquidity above $10k.” Then click **Search**.
3. Compare each threshold with the observed value on a match card. Click the card and switch between **1h** and **15m** in the pool inspector to see how the chart changes.
4. Expand **Run details** below the results to see how many pools passed each stage.

Live results vary. If no pools match, try a broader search such as `Find pools with liquidity above $10k.`

## Video demo

- [Watch the walkthrough (2 min 5 s)](https://github.com/user-attachments/assets/3a517daa-0ebf-4fb2-96fe-ea3499dc8b1d) or [download the 34-second film with sound](https://github.com/NIkOS-0/SolanaScope/releases/download/demo-video/solana-scope-launch.mp4). The short film uses mock data.

## Project resources
- **Engine:** [`sol-core`](https://github.com/NIkOS-0/sol-core) (MIT), our open-source behavioral search library built during this hackathon
- **Internal docs:** `docs/superpowers/specs/` (design, main user flow, multiuser service spec)

---

## Table of contents

1. [Features](#features)
2. [Architecture](#architecture)
3. [How a request flows](#how-a-request-flows)
4. [Accounts, sessions, quotas](#accounts-sessions-quotas)
5. [The agents service](#the-agents-service)
6. [Data sources and the engine](#data-sources-and-the-engine)
7. [Backend API reference](#backend-api-reference)
8. [Frontend](#frontend)
9. [Tech stack](#tech-stack)
10. [Local setup](#local-setup)
11. [Configuration](#configuration)
12. [Testing and CI](#testing-and-ci)
13. [Production deployment (Docker)](#production-deployment-docker)
14. [Known issues](#known-issues)
15. [Limitations](#limitations)
16. [Planned / not implemented yet](#planned--not-implemented-yet)
17. [How CoinGecko API is used](#how-coingecko-api-is-used)
18. [How Solana is used](#how-solana-is-used)
19. [Quick start for judges](#quick-start-for-judges) and [video demo](#video-demo)
20. [Built during the hackathon](#built-during-the-hackathon)
21. [Attribution & license](#attribution--license)

---

## Features

### Behavioral search

- **Natural-language search.** A user-facing agent and a data agent (both LLM-driven, running on
  `@mozaik-ai/core`) turn your text into a `sol-core` Query: version `1.0`, network `solana`,
  `analytics` / `pattern` / `hybrid` mode, AND/OR/NOT condition groups, per-condition params
  (`window`, `tf`, `period`, `lookback`), ranking and `missing_data_policy`.
- **Explainable results.** Every match lists each condition with the target, the actual value, its unit,
  the source, `as_of` timestamp, params, notes and pass/fail/unknown status. Soft (weighted) conditions are
  labelled; patterns show similarity, timeframe, algorithm, matched window and structure checks.
- **Full run evidence.** "Run details" shows the executed DSL, cascade stages with counts, budget-skipped
  candidates, an exclusion sample (pool, stage, reason), API calls used and the sol-core version.
- **Honest data policy.** Missing data is `unknown`, never `0`; `market_cap_usd` is never substituted with
  `fdv_usd`; the LLM never invents numbers.

### Pool inspector

- Click any match to open a full-width inspector with price, liquidity, market cap, FDV, 24h volume and
  change, buys/sells, pool age, token mints, Solscan/DexScreener links and a candlestick + volume chart
  (`lightweight-charts`).
- Timeframes: `1m`, `5m`, `15m`, `1h`, `4h`, `1d`.
- **Paginated history.** "Load older candles" fetches 300-bar pages with `before_ts` from the backend and
  merges them (de-duplicated, sorted). The header shows how many candles are loaded and since when.
- Close by clicking the card again or pressing `Esc`.

### Chat and follow-ups

- Follow-up questions about a token from the current results ("tell me more about SLUSD", "why did it
  match") use the current match list as context and do not replace it; new search requests update results.
- A deterministic intent resolver routes obvious follow-ups straight to pool details; everything else goes
  through the agents.
- Answers stream over SSE and are rendered with inline markdown (bold, italic, inline code, http(s) links).

### Accounts and product state

- Email/password accounts (Supabase Auth) with cookie sessions, chat history stored per user, daily usage
  quotas and per-IP/per-user rate limits.
- The header shows the signed-in email, the daily message counter ("resets 00:00 UTC"), orchestrator health,
  universe size/freshness and CoinGecko budget status.

---

## Architecture

Three services plus the engine library and Supabase:

```
Browser
  │  HTTPS (one origin)
  ▼
Caddy ── /            ──► landing/ (static Scope Ecosystem site)
      ├─ /app/*       ──► web   (static Vite build served by nginx)
      └─ /api/*       ──► backend (FastAPI, package "lens")  :8000
                             │  X-Service-Token
                             ├──► agents (@mozaik-ai/core, Express)  :8787  (internal only)
                             │        │  X-Service-Token → /api/v1/*
                             │        ▼
                             │    backend /api/v1  ──► sol-core router ──► CoinGecko
                             │
                             ├──► Supabase Postgres   (profiles, sessions, history, usage)
                             └──► Supabase Auth       (email/password, verification, recovery)
```

| Service | Package | Tech | Port | Responsibility |
|---|---|---|---|---|
| **web** | `solanascope-web` | React 19, TypeScript, Vite, react-router 7, lightweight-charts | 5173 (dev) / 80 (container) | UI only. No secrets, no direct calls to agents. |
| **backend** | `lens` | Python 3.12+, FastAPI, SQLAlchemy 2, Alembic, psycopg | 8000 | Product API, auth sessions, quotas, rate limits, chat proxy, pool proxy, mounts the sol-core router. |
| **agents** | `solanascope-agents` | TypeScript, Express 5, `@mozaik-ai/core` 6, OpenAI SDK | 8787 | Two LLM agents (user-facing + data), tool calling, intent routing. Internal only. |
| **engine** | `sol-core` | Python, pydantic, numpy | in-process | DSL, metric registry, cascade search, DTW patterns, CoinGecko adapter, budget governor, SQLite cache. |
| **Supabase** | cloud | Postgres + GoTrue | cloud | `auth.users` for email accounts, our product tables, hosted Postgres. |

Key boundaries:

- The browser only talks to the backend (through Caddy in production, through the Vite proxy in dev).
- Agents require `X-Service-Token` and a user id; they are never published to the internet.
- `sol-core` contains no product logic: no users, sessions, history or quotas. Those live in `lens`.
- Supabase keys (`ANON`, `SERVICE_ROLE`) are server-side only, in `backend`/`lens`. The frontend never sees them.

---

## How a request flows

### 1. Sign-up and sign-in

1. `POST /api/auth/register` → backend calls Supabase Auth `signup`. Supabase sends a confirmation email.
   If the email already has a confirmed account, Supabase obfuscates the response (`identities: []`) and the
   backend answers `409 email_already_registered`; the UI offers "Sign in" / "Reset password".
2. The user confirms the email (Supabase-hosted link, redirected to the app's configured Site URL).
3. `POST /api/auth/login` → backend calls Supabase `token?grant_type=password`, validates the returned
   access token with `GET /auth/v1/user`, upserts a row in `profiles`, creates a random session token
   (32 bytes urlsafe; only its SHA-256 is stored in `auth_sessions`) and sets it as an HttpOnly cookie.
4. `GET /api/auth/me` resolves the cookie to a profile. `POST /api/auth/logout` revokes the session and
   clears both cookie spellings.

### 2. A search message

1. Web `POST /api/chat` (cookie session) with `{message, context?, chat_session_id?}`.
2. Backend checks the daily quota and chat rate limit, creates/loads the `chat_sessions` row, stores the
   user message, then opens a streaming request to agents `POST /api/chat` with `X-Service-Token` and
   `X-User-Id`.
3. Agents acquire a concurrency slot (semaphore) and mark the user busy (one in-flight turn per user).
   A fresh Mozaik runtime is created for this request (see below).
4. The intent resolver decides: obvious follow-up → fetch pool details from the orchestrator and answer
   directly; otherwise the user-facing agent is asked, which calls the `find_matching_tokens` tool.
5. The data agent (second Mozaik agent) picks sol-core tools (`list_metrics`, `get_query_schema`,
   `list_patterns`, `execute_search`, `get_pool`) and calls the orchestrator `/api/v1/*` with the service
   token. The engine evaluates the Query against the universe and returns matches with evidence.
6. The data agent returns a compact JSON summary; the user-facing agent writes the final answer; agents
   stream `status` events while working and finish with `answer`, `result` (the search summary) and `done`.
7. Backend forwards the SSE stream unchanged to the browser (`X-Accel-Buffering: no` for Caddy), and when the
   stream ends stores the assistant message, the `query_runs` row and the usage counters, and returns
   `X-Chat-Session-Id` in the response headers.

### 3. Pool inspector

- Opening a match: web `GET /api/pools/{address}?tf=` → backend proxy → agents `/api/pools/:address`
  (service token) → backend `/api/v1/pools/{address}?tf=` → sol-core router → provider `get_ohlcv`.
- Loading older candles: web `GET /api/pools/{address}/ohlcv?tf=&before_ts=&limit=` → backend calls the
  sol-core `DataProvider.get_ohlcv(address, tf, limit, before_ts)` directly (no agents hop), cached in the
  SQLite OHLCV cache.

---

## Accounts, sessions, quotas

### Auth model

- Email + password only. Supabase Auth owns passwords, email verification and recovery; SolanaScope never
  stores a password.
- The backend issues its own session cookie; the Supabase JWT is never sent to the browser.
- Cookie: `ss_session` in development, `__Host-ss_session` in production (`ENV=prod`), with `HttpOnly`,
  `Secure` (prod), `SameSite=Lax`, `Path=/`, lifetime `SESSION_TTL_SECONDS` (default 7 days).
- Expired sessions of a user are purged opportunistically when a new one is created.

### Quotas (free tier)

- Daily counters live in `usage_daily`, keyed by user and UTC day: they **reset at 00:00 UTC** (a new row is
  created lazily on first use after midnight).
- `USER_DAILY_MESSAGES` (default 200) is enforced: over the limit → `429 quota_exceeded`.
- `USER_DAILY_SEARCHES` (default 50) is counted and reported by `GET /api/usage`; searches are counted when
  the turn produced a search summary.

### Rate limits

- In-memory token buckets (`lens/ratelimit.py`): per IP on register/login/recover/reset
  (`RATE_LIMIT_AUTH_PER_MIN`, default 10/min) and per user on chat and OHLCV pagination
  (`RATE_LIMIT_CHAT_PER_MIN`, default 10/min). Over the limit → `429 too_many_requests`.

### Security

- CSRF: unsafe methods under `/api` with a foreign `Origin` header are rejected (`403 origin_not_allowed`);
  allowed origins are `CORS_ORIGINS` plus the request's own origin.
- Response headers: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`,
  `Permissions-Policy`, `Cache-Control: no-store` on `/api/auth/*`, `X-Request-Id` on every response.
- Access logs carry method, path, status, duration and request id; never tokens or keys.
- CORS middleware exists only in development; production is single-origin behind Caddy.
- In production the backend refuses to start with a default `SERVICE_TOKEN` or without `SESSION_SECRET`.

### Product tables (Supabase Postgres, managed by Alembic)

| Table | Purpose |
|---|---|
| `profiles` | `id` = `auth.users.id`, display name, timestamps |
| `auth_sessions` | session token hashes, expiry, revocation, user agent, IP |
| `chat_sessions` | one per conversation, owned by a user |
| `messages` | user/assistant messages |
| `query_runs` | executed query, search summary, calls used |
| `usage_daily` | per-user daily message/search counters |

The `auth` schema belongs to Supabase and is not modified; `profiles.id` references `auth.users.id`.

---

## The agents service

The agents service hosts two Mozaik agents:

- **Agent-1 (user-facing, "SolanaScope").** Talks to the user, has a single tool `find_matching_tokens`
  that delegates to Agent-2, and writes the final English answer using only returned numbers.
- **Agent-2 (data agent).** Receives the request, chooses sol-core tools, builds the Query, retries on
  validation errors (max 2), and replies with compact JSON only.

### Multi-tenancy

`@mozaik-ai/core`'s `defineRuntime()` is a process-wide singleton ("Runtime already initialized"). To serve
several users in one process, `createSession()` calls `defineRuntime()` freshly for every request, so each
turn gets its own runtime, state, agents and tool instances. Per-turn state (`lastSearch`,
`searchRanThisTurn`) lives in a `TurnState` object, not in module globals. A `Semaphore`
(`MAX_CONCURRENT_USERS`, default 4) bounds concurrent turns, and a per-user busy set allows only one
in-flight turn per user. `gemini-client` keeps thought signatures per client instance, never globally.

### LLM providers

- Default: **OpenRouter** (`https://openrouter.ai/api/v1`) with `deepseek/deepseek-v4.1-flash-1017`
  (OpenAI-compatible; 1M context, tool calling, structured outputs). The Mozaik model specification for it is
  declared in `agents/src/runtime.ts` (name = model id, context/output limits, supported context item types).
- Fallback: **Gemini** (`LLM_PROVIDER=gemini`, `gemini-3.5-flash-lite`) through its OpenAI-compatible endpoint.
  Gemini needs a custom fetch that re-attaches `thought_signature` to tool-call continuations
  (`agents/src/gemini-client.ts`); OpenRouter does not.
- `LLM_MODEL` selects the model; legacy `MOZAIK_MODEL` is only honored in Gemini mode.

### Internal API (agents)

| Endpoint | Auth | Purpose |
|---|---|---|
| `GET /healthz` | none (internal network) | liveness + configured LLM provider/model/key presence |
| `GET /api/health` | service token | orchestrator health/budget proxy |
| `GET /api/pools/:address?tf=` | service token | pool snapshot + OHLCV proxy |
| `POST /api/chat` | service token + `X-User-Id` | SSE chat turn |

SSE events: `status` (progress phases: start/route/tool/data), `answer` (`{text}`), `result`
(`{summary}`), `done`, `error` (`{error, message}`).

---

## Data sources and the engine

`sol-core` (mounted at `/api/v1`) provides:

- **Query DSL and validation** (pydantic models, JSON Schema available at `GET /api/v1/query-schema`).
- **Metric registry** (`GET /api/v1/metrics`): snapshot metrics (price, market cap, FDV, liquidity, volumes,
  price changes, buys/sells/buyers/sellers, pool age, derived ratios, percentile rank) and OHLCV series
  metrics (RSI, EMA, SMA, MACD histogram, ATR%, Bollinger width, ROC, volume z-score, max drawdown,
  volatility).
- **Search cascade** (`POST /api/v1/search/execute`): universe → data available → hard snapshot filters →
  soft pre-rank → OHLCV fetch (capped) → hard series → pattern prefilter → pattern matching → ranking.
  Every stage reports counts; budget-skipped candidates are reported, not silently dropped.
- **Pattern library and DTW matching** (`GET /api/v1/patterns`, z-normalized DTW with Sakoe–Chiba band).
- **Data providers**: `CoinGeckoProvider` (megafilter universe, OHLCV, token info; budget governor + SQLite
  cache) or `FixtureProvider` (recorded snapshot, fully offline).

The universe (default 300 pools by 24h volume) is refreshed at startup and then every
`UNIVERSE_REFRESH_SEC` (default 600s) when running live. OHLCV responses are cached with a TTL equal to the
bar duration.

---

## Backend API reference

Public (cookie session where noted):

| Method & path | Session | Purpose |
|---|---|---|
| `POST /api/auth/register` | — | create Supabase user, send confirmation |
| `POST /api/auth/login` | — | verify credentials, set session cookie |
| `POST /api/auth/recover` | — | send password recovery email |
| `POST /api/auth/reset` | — | set a new password with a recovery token |
| `GET /api/auth/me` | ✔ | current profile |
| `POST /api/auth/logout` | ✔ (cookie) | revoke session, clear cookie |
| `POST /api/chat` | ✔ | SSE chat turn, persists history |
| `GET /api/chat/sessions` | ✔ | last 50 conversations |
| `GET /api/chat/sessions/{id}/messages` | ✔ | messages of one conversation (owner only) |
| `DELETE /api/chat/sessions/{id}` | ✔ | delete a conversation (owner only) |
| `GET /api/usage` | ✔ | today's counters and limits |
| `GET /api/pools/{address}` | ✔ | pool snapshot + OHLCV via agents |
| `GET /api/pools/{address}/ohlcv` | ✔ | paginated OHLCV (`tf`, `before_ts`, `limit` ≤ 1000) |
| `GET /api/health` | ✔ | orchestrator health/budget via agents |

Internal (service token `X-Service-Token`, used by agents):

| Path | Purpose |
|---|---|
| `/api/v1/search/compile`, `/api/v1/search/execute` | DSL compile / execute |
| `/api/v1/metrics`, `/api/v1/patterns` | catalogs |
| `/api/v1/pools/{address}?tf=` | pool detail |
| `/api/v1/health`, `/api/v1/healthz`, `/api/v1/query-schema` | health / schema |

---

## Frontend

React 19 single-page app, TypeScript, react-router 7.

- **Pages** (`web/src/pages`): `Login`, `Register`, `Recover`, `Reset`, `Chat` (the main workspace),
  `Terms`, `Privacy`.
- **Auth** (`web/src/auth`): `AuthProvider` (`loading | anonymous | authenticated`, login/logout/refresh),
  `RequireAuth` route guard, `friendlyAuthError` mapping API errors to human text.
- **API layer** (`web/src/api`): `client.ts` (fetch with `credentials: "include"`, `ApiError`; base URL is
  same-origin by default), `auth`, `agents` (SSE chat), `pools`, `health`.
- **Hooks**: `useChat` (messages, summary, status, busy, chat session id), `useUsage`.
- **Components**: chat panel, results panel with match cards, pool inspector, price chart, inline markdown
  renderer.
- **Libs**: `lib/markdown.ts` (safe inline markdown → segments), `lib/ohlcv.ts` (merge paginated candles).
- **Dev proxy:** `vite.config.ts` forwards `/api` to `http://localhost:8000`, so the app works with a
  relative API base in development and behind Caddy in production.
- **[Mock mode](#mock-mode):** The browser supplies sample chat responses, pool details and charts. Sign-in still requires the backend and Supabase.

---

## Tech stack

| Layer | Choices |
|---|---|
| Frontend | React 19, TypeScript 5, Vite 7, react-router 7, lightweight-charts 5, vitest |
| Backend | Python 3.12+, FastAPI, SQLAlchemy 2, Alembic, psycopg 3, httpx, uvicorn, pytest, ruff |
| Agents | TypeScript, Express 5, `@mozaik-ai/core` 6, OpenAI SDK, tsx, vitest |
| Engine | `sol-core` (pydantic, numpy, httpx) |
| Data | CoinGecko onchain API |
| Identity & DB | Supabase (Postgres + GoTrue) |
| Deployment | Docker Compose, Caddy (automatic HTTPS), nginx (static web) |

---

## Local setup

Prerequisites: Python ≥ 3.12, Node ≥ 22, a Supabase project, and `sol-core` checked out next to this repo.
Run the commands for each service in a separate terminal starting at the repository root. For [mock mode](#mock-mode), complete steps 1 and 2, skip step 3, then follow the mock instructions in step 4.

### 1. Supabase

- Create a project and copy `DATABASE_URL` (Session pooler), `SUPABASE_URL`, `SUPABASE_ANON_KEY`,
  `SUPABASE_SERVICE_ROLE_KEY`.
- Authentication → Email provider: enabled, "Confirm email" on if you want verification emails.
- Authentication → URL Configuration: `Site URL = http://localhost:5173/app/`, add
  `http://localhost:5173/app/**` (including `/app/reset`) to Redirect URLs.

### 2. Backend

```bash
cd backend
python -m venv .venv && . .venv/bin/activate
pip install -e ../../sol-core -e ".[dev]"
cp .env.example .env                        # fill DATABASE_URL, SUPABASE_*, SESSION_SECRET
alembic upgrade head
uvicorn lens.app:app --port 8000
```

### 3. Agents

```bash
cd agents
npm install
cp .env.example .env     # OPENROUTER_API_KEY (or GEMINI_API_KEY), SERVICE_TOKEN, ORCHESTRATOR_URL
npm run dev              # http://localhost:8787
```

### 4. Web

```bash
cd web
npm install
npm run dev              # http://localhost:5173/app/ (proxies /api to :8000)
```

#### Mock mode

Keep the backend running on port 8000. Start Vite with the following commands **instead of** the normal web commands above. You can skip the agents service and LLM keys. Leave `DATA_PROVIDER=fixture` in `backend/.env` to use local market data without a CoinGecko key.

```bash
cd web
npm install
VITE_MOCK=1 npm run dev
```

Open [localhost:5173/app/](http://localhost:5173/app/). Create an account if needed, confirm your email if prompted, then sign in. The **Mock data** badge appears after sign-in. Every search returns the same two sample matches, STRN and FUNNY, regardless of the prompt. Restart Vite without `VITE_MOCK` to use the agents again.

### Smoke checks

Check the backend in either mode with `curl -s localhost:8000/api/v1/healthz`. Expect `{"status":"ok"}`.

For the full stack, also run `curl -s localhost:8787/healthz` to check the agents service.

Open http://localhost:5173/app/, sign in and try the [sample search](#quick-start-for-judges).

Live market data: set `DATA_PROVIDER=coingecko` in `backend/.env` (the CoinGecko key stays server-side).
The default `fixture` provider replays the recorded snapshot in `sol-core/fixtures/` and makes no network calls.

---

## Configuration

### Backend (`backend/.env`, see `backend/.env.example`)

| Variable | Default | Meaning |
|---|---|---|
| `ENV` | `dev` | `dev` or `prod` (prod enables fail-fast and `__Host-` cookies) |
| `DATA_PROVIDER` | `fixture` | `fixture` or `coingecko` |
| `FIXTURES_DIR` | `../../sol-core/fixtures` | fixture snapshot root |
| `COINGECKO_API_KEY`, `COINGECKO_BASE_URL` | — / Pro API | live data credentials |
| `RPM_LIMIT`, `DAILY_CREDIT_BUDGET`, `UNIVERSE_SIZE`, `UNIVERSE_REFRESH_SEC` | 450 / 9000 / 300 / 600 | engine budget settings |
| `CACHE_PATH` | `./scope_cache.sqlite` | OHLCV/universe cache |
| `DATABASE_URL` | — | Supabase Postgres connection string |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | — | Supabase Auth/API keys (server-side only) |
| `SESSION_SECRET` | — | required in prod |
| `SESSION_TTL_SECONDS` | 604800 | session lifetime |
| `SERVICE_TOKEN` | `dev-service-token` | shared secret with agents; must change in prod |
| `CORS_ORIGINS` | `http://localhost:5173` | dev CORS; also the allowed Origin set for CSRF checks |
| `AGENTS_URL` | `http://localhost:8787` | agents base URL |
| `USER_DAILY_MESSAGES`, `USER_DAILY_SEARCHES` | 200 / 50 | free-tier quotas |
| `RATE_LIMIT_AUTH_PER_MIN`, `RATE_LIMIT_CHAT_PER_MIN` | 10 / 10 | token-bucket limits |

### Agents (`agents/.env`, see `agents/.env.example`)

| Variable | Default | Meaning |
|---|---|---|
| `LLM_PROVIDER` | `openrouter` | `openrouter` or `gemini` |
| `LLM_MODEL` | `deepseek/deepseek-v4.1-flash-1017` | model id |
| `OPENROUTER_API_KEY`, `OPENROUTER_BASE_URL` | — / `https://openrouter.ai/api/v1` | OpenRouter access |
| `OPENROUTER_SITE_URL`, `OPENROUTER_APP_NAME` | — / `SolanaScope` | optional attribution headers |
| `GEMINI_API_KEY` | — | only for `LLM_PROVIDER=gemini` |
| `ORCHESTRATOR_URL` | `http://localhost:8000` | backend base URL |
| `SERVICE_TOKEN` | `dev-service-token` | must match backend |
| `PORT` | 8787 | HTTP port |
| `MAX_CONCURRENT_USERS` | 4 | concurrent agent turns |
| `ALLOWED_ORIGIN` | — | only for direct browser access in dev |

### Web (`web/.env.local`, see `web/.env.example`)

| Variable | Default | Meaning |
|---|---|---|
| `VITE_API_URL` | empty | empty = same origin (Vite proxy in dev, Caddy in prod) |
| `VITE_MOCK` | `false` | `1` enables sample search results and charts after sign-in. Backend and Supabase required. |

For Docker, all backend and agents variables go into one root `.env` (see `.env.production.example`).

---

## Testing and CI

| Suite | Command | Count | Covers |
|---|---|---|---|
| Backend | `cd backend && ruff check . && pytest -q` | 37 tests | sessions (create/expire/revoke), auth routes with a fake Supabase client, chat proxy + persistence + quota, history ownership, hardening (headers, Origin check, rate limit, cookie clearing), pool proxy, OHLCV pagination route |
| Agents | `cd agents && npm run typecheck && npm test` | 10 tests | per-session state isolation, semaphore, LLM config resolution |
| Web | `cd web && npm test && npm run build` | 11 tests | inline markdown parser, OHLCV merge, warning labels; `tsc` + Vite build |

Tests never touch the network: CoinGecko is `FixtureProvider`, Supabase Auth is faked, HTTP to agents is
mocked with `httpx.MockTransport`, and the DB is in-memory SQLite.

The [CI workflow](.github/workflows/ci.yml) uses `workflow_dispatch` for manual runs. It defines three jobs (`backend`, `agents`, `web`).

---

## Production deployment (Docker)

Requirements: a VPS with Docker and Docker Compose, ports 80/443 open, a domain pointing at it, and a
Supabase project.

```bash
git clone https://github.com/NIkOS-0/SolanaScope.git && cd SolanaScope
cp .env.production.example .env      # fill in secrets; never commit it
docker compose up -d --build         # backend runs alembic upgrade head on start
```

Compose services (see `docker-compose.yml`):

- `caddy` — publishes 80/443, terminates TLS (automatic certificates), serves `landing/` at `/`, routes `/app/*` to `web` and proxies
  `/api/*` to the backend with SSE unbuffered (`flush_interval -1`). `Caddyfile` in the repo root.
- `web` — nginx serving the Vite build (`web/Dockerfile`, `web/nginx.conf`).
- `backend` — `backend/Dockerfile`; installs `sol-core` from the git tag (override with `SOL_CORE_SPEC`);
  runs migrations via `docker-entrypoint.sh`.
- `agents` — `agents/Dockerfile`; no published ports, reachable only on the Compose network.

Before going live:

- `DATABASE_URL` must be the Supabase **pooler** string: the direct host `db.<ref>.supabase.co` is
  IPv6-only and unreachable from the Docker bridge network (Session pooler :5432; for transaction pooler
  :6543 append `?prepare_threshold=0`).
- `DOMAIN`, `CORS_ORIGINS=https://<domain>`; set `SITE_URL` to `https://<domain>/app/` and allow `https://<domain>/app/reset` in
  Supabase; configure SMTP in Supabase for reliable confirmation/reset emails.
- Generate long random `SERVICE_TOKEN`, `SESSION_SECRET` (`openssl rand -hex 32`).
- Keep `agents` unpublished; the backend is its only client.

Updates: `git pull && docker compose up -d --build`. Logs: `docker compose logs -f backend agents`.
Caddy data and the OHLCV cache live in named volumes; Postgres data lives in Supabase.

### Deploying behind a shared edge proxy

If the host already runs a reverse proxy on ports 80/443 (for other projects), use the edge override
instead of the bundled Caddy:

```bash
docker compose -f docker-compose.yml -f docker-compose.edge.yml up -d
```

- `caddy` is disabled (it only runs with `--profile standalone`).
- `web` is published on `127.0.0.1:18090`, `backend` on `127.0.0.1:18091` and `landing` on `127.0.0.1:18092`
  (`WEB_HOST_PORT`, `BACKEND_HOST_PORT` and `LANDING_HOST_PORT` override them).
- Add a site to the existing proxy, e.g. for Caddy:

  ```
  solana-scope.example.sslip.io {
      redir /app /app/ 308
      handle_path /app/* {
          reverse_proxy 127.0.0.1:18090
      }
      handle /api/* {
          reverse_proxy 127.0.0.1:18091
          # flush_interval -1 keeps the chat SSE stream unbuffered
      }
      handle {
          reverse_proxy 127.0.0.1:18092
      }
  }
  ```

- `agents` stays internal to the Compose network.
- Prebuilt images can be shipped instead of building on the server:
  `docker save solanascope-backend solanascope-agents solanascope-web | gzip | ssh host 'gunzip | docker load'`,
  then `docker compose ... up -d --no-build` (set `COMPOSE_PROJECT_NAME=solanascope` so image names match).

---

## Known issues

- **Fixture mode is a snapshot, not live data.** The default provider replays the CoinGecko snapshot in
  `sol-core/fixtures/` (`recorded_at` in `fixtures/meta.json`); `as_of` is the query time,
  `universe_as_of` is the snapshot time. Set `DATA_PROVIDER=coingecko` for live data.
- **Liquidity fallback.** With no soft conditions, `final_score` is `null`; the engine ranks by liquidity and
  adds `ranking_fallback_liquidity` to `warnings`.
- **Market cap may be unknown.** `market_cap_usd` is `null` for unverified tokens; FDV is shown separately
  and never substituted.
- **Internal health is protected.** Browser health/budget goes through the agents proxy; direct calls to
  `/api/v1/health` need the service token.
- **Supabase email delivery** can be rate-limited with the built-in SMTP; configure your own SMTP for
  dependable confirmation/reset emails.
- **Daily quotas are UTC-day based**, so the reset happens at 00:00 UTC, not in the user's local timezone.
- **Shared CoinGecko budget.** The engine budget is per API key; all users share it.
- **OHLCV depth.** Series metrics inside a search read at most 300 bars; the pool inspector can page deeper.

## Limitations

- Match scores measure similarity to your query. They are **not** a probability of price increase.
- The chart shows total volume; buy/sell volume split and individual trades are not displayed.
- Chat follow-ups preserve the match list but depend on agent tool choice and may still trigger a new search
  when the question changes search criteria.
- Metrics for "growth different from SOL/market trends" (no benchmark series) and trader liquidations (no
  liquidation data in the source) are not expressible; the agent marks them as unsupported assumptions.
- Answers are in English.

## Planned / not implemented yet

- **Pattern search overlay in the UI** (engine-side pattern matching exists; drawing the matched window over
  the chart is planned).
- **What happened next** — forward returns after historical pattern matches.
- **Verifiable share cards** — snapshot → sha256 → SPL Memo transaction signed by the user's wallet →
  share page with on-chain attestation. (This is where a Solana wallet will be used; login is email-only.)
- **Daily Solana Behavior Report**.
- Billing/paid tiers (the data model already tracks daily usage).

---

## How CoinGecko API is used

- `/onchain/pools/megafilter` (Solana) → the searchable universe and all snapshot metrics (price, market
  cap, FDV, liquidity, volumes, price changes, buys/sells, buyers/sellers, pool age).
- `/onchain/networks/solana/pools/{address}/ohlcv/{timeframe}` → indicators, pattern matching, the pool
  inspector chart and paginated history.
- Both are called by `sol-core` inside the backend process. The CoinGecko key never leaves the server.
- Every value shown in the UI comes from these endpoints (or is computed from them), labelled with its
  source and timestamp. Every data widget shows "Data: CoinGecko".

## How Solana is used

- All searched assets are Solana SPL / Token-2022 tokens and their DEX pools, identified by mint and pool
  address; the whole product is Solana on-chain analytics.
- Wallet-based attestation of share cards (SPL Memo program) is planned, not yet implemented; account
  login uses email only.

---

## Built during the hackathon

Everything in this repository and in `sol-core` was built from December 1, 2026.

## Attribution & license

Market data by [CoinGecko](https://www.coingecko.com/en/api). Not financial advice. MIT, see [LICENSE](LICENSE).
