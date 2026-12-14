# SolanaScope

**Search Solana tokens by behavior, then share findings anyone can verify.**

SolanaScope is a research tool for on-chain analysts and crypto writers. Type what you're looking for ("tokens where 1h volume tripled but price barely moved, liquidity above $50k"), check and edit how it was interpreted, and get ranked matches where every number is explained. Then turn a finding into a share card whose contents are hash-attested on Solana, so readers can verify it wasn't edited after the fact.

> Built for the CoinGecko × Superteam **Long Tail** hackathon — track **Analytics, Data & Media**. 🚧 Work in progress.

- **Live app:** _TBD_
- **Demo video (≤ 3 min):** _TBD_
<<<<<<< Updated upstream
<<<<<<< Updated upstream
<<<<<<< Updated upstream
<<<<<<< Updated upstream
- **Engine:** [`sol-core`](https://github.com/NIkOS-0/sol-core/tree/v0.1.1) (MIT), our open-source behavioral search library built during this hackathon
=======
- **Engine:** [`sol-core`](https://github.com/NIkOS-0/sol-core) (MIT), our open-source behavioral search library built during this hackathon
>>>>>>> Stashed changes
=======
- **Engine:** [`sol-core`](https://github.com/NIkOS-0/sol-core) (MIT), our open-source behavioral search library built during this hackathon
>>>>>>> Stashed changes
=======
- **Engine:** [`sol-core`](https://github.com/NIkOS-0/sol-core) (MIT), our open-source behavioral search library built during this hackathon
>>>>>>> Stashed changes
=======
- **Engine:** [`sol-core`](https://github.com/NIkOS-0/sol-core) (MIT), our open-source behavioral search library built during this hackathon
>>>>>>> Stashed changes

## Features

- **Natural-language behavioral search.** An LLM compiles your text into a validated query DSL. You see every interpreted condition, the assumptions made and anything unsupported, and you can edit before running.
- **Explainable results.** For each token: every condition with its actual value, source and timestamp; data coverage; the full search cascade, including what was excluded and why.
- **Full search evidence in UI.** Match cards show condition evidence (`actual` vs target, source, `as_of`, notes/params) and pattern details (status/similarity, timeframe/algorithm, matched window, structure checks). Run details include stages, budget-skipped candidates, exclusion sample, API calls used, sol-core version, and the executed Query DSL.
- **Pool inspector with live chart.** Click any match to open a full-width panel with price, liquidity, market cap/FDV, 24h volume and change, buys/sells, pool age, token mints and explorer links, plus a candlestick chart with volume. Timeframes: `1m`, `5m`, `15m`, `1h`, `4h`, `1d`. Click the card again or press `Esc` to close.
- **Follow-up questions keep results.** Follow-up questions about a token from current results (e.g. "tell me more about SLUSD") use chat context / pool details without replacing the existing match list; new search requests update results.
- **Health & budget indicator.** Header shows orchestrator health (`ok/degraded`), universe size/freshness, and CoinGecko budget status via an agents-side proxy (service token stays server-side). Supports manual refresh and auto-refresh while the tab is visible.

### Planned / in progress

- **Pattern search with overlay.** Match chart shapes (double bottom, accumulation, breakout, ...) on 5m/15m/1h candles with z-normalized DTW. The matched window is drawn over the chart.
- **What happened next.** Historical matches of the same pattern across Solana pools, with forward returns at +4h/+24h/+72h, quantiles and drawdowns. No look-ahead, an honest "not enough data" state, and an explicit survivorship-bias note.
- **Verifiable share cards.** Snapshot a result → sha256 → sign a Memo transaction (`solanascope:v1:<sha256>`) with your wallet → shareable page and X card showing "Attested at slot X by ...". Anyone can recompute the hash in the browser.
- **Daily Solana Behavior Report.** Six behavioral scenarios run every day, published as a page plus a ready-to-post X thread.

## How CoinGecko API is used

- `/onchain/pools/megafilter` (Solana) → the searchable universe and all snapshot metrics (price, market cap, FDV, liquidity, volumes, price changes, buys/sells, buyers/sellers, pool age).
- `/onchain/networks/solana/pools/{address}/ohlcv/{timeframe}` → indicators, pattern matching, charts and historical outcomes.
- The pool inspector calls the same OHLCV endpoint through the agents proxy (`GET /api/pools/{address}?tf=<1m|5m|15m|1h|4h|1d>`). The CoinGecko key and service token stay server-side and are never exposed to the browser.
- The UI health indicator reads orchestrator health/budget through the agents proxy (`GET /api/health`), which calls protected `/api/v1/health` server-side with the service token.
- Every value shown in the UI comes from these endpoints (or is computed from them), labelled with its source and timestamp. Attribution appears on every data widget.

## How Solana is used

- **Memo-program attestation:** the user signs a transaction with the SPL Memo program carrying the snapshot's sha256. The backend verifies it via `getTransaction` (signer, slot, memo, success) and the share page links to the explorer.
- **On-chain market data:** all searched assets are Solana SPL / Token-2022 tokens and their DEX pools, identified by mint and pool address.

## Local setup

Three services: backend (orchestrator + sol-core router, `:8000`), agents (Mozaik + LLM, `:8787`), and web (Vite, `:5173`). Run each block from the repository root in its own terminal. `sol-core` is expected next to this repository.

```bash
# 1. backend
cd backend
python -m venv .venv && . .venv/bin/activate
<<<<<<< Updated upstream
pip install -e ../../sol-core -e ".[dev]"   # or: pip install "sol-core @ git+https://github.com/NIkOS-0/sol-core@v0.1.1"
=======
pip install -e ../../sol-core -e ".[dev]"   # or: pip install "sol-core @ git+https://github.com/NIkOS-0/sol-core@v0.1.0"
<<<<<<< Updated upstream
<<<<<<< Updated upstream
<<<<<<< Updated upstream
>>>>>>> Stashed changes
=======
>>>>>>> Stashed changes
=======
>>>>>>> Stashed changes
=======
>>>>>>> Stashed changes
cp .env.example .env                         # DATA_PROVIDER=fixture by default; CoinGecko key only for live data
uvicorn lens.app:app --port 8000

# 2. agents (new terminal)
cd agents
npm install
cp .env.example .env                         # LLM keys (OpenRouter by default), ORCHESTRATOR_URL, SERVICE_TOKEN
npm run dev                                  # http://localhost:8787

# 3. web (new terminal)
cd web
npm install
npm run dev                                  # http://localhost:5173
```

Mock UI without backend/agents (includes clickable matches and chart data):

```bash
cd web
VITE_MOCK=1 npm run dev
```

Smoke checks:

```bash
curl -s localhost:8000/api/v1/healthz
curl -s -H "X-Service-Token: dev-service-token" localhost:8000/api/v1/health
curl -s localhost:8787/healthz
curl -s localhost:8787/api/health
curl -s "localhost:8787/api/pools/<pool-address>?tf=1h"
```

Live market data: set `DATA_PROVIDER=coingecko` in `backend/.env` (the CoinGecko key stays server-side) and restart the backend. The default `fixture` provider replays the recorded snapshot in `sol-core/fixtures/` and makes no network calls.

### Production (Docker)

Multi-user deployment behind Caddy with automatic HTTPS:

```bash
cp .env.production.example .env     # fill in secrets; never commit it
docker compose up -d --build        # migrations run on backend start
```

- `Caddyfile` serves the web app and proxies `/api/*` to the backend (SSE is not buffered).
- The agents service is internal-only: no published ports, `X-Service-Token` required.
- Use the Supabase **pooler** connection string for `DATABASE_URL` inside Docker
  (the direct `db.<ref>.supabase.co` host is IPv6-only).
- CI: `.github/workflows/ci.yml` (ruff + pytest, agents typecheck/tests, web build).

## Known issues

- **Fixture mode is a snapshot, not live data.** The default provider replays the CoinGecko snapshot in `sol-core/fixtures/` (`recorded_at` in `fixtures/meta.json`). `as_of` in a result is the query time; `universe_as_of` is the market snapshot time. Attribution still says "Data: CoinGecko" because the fixtures are recorded CoinGecko responses. Set `DATA_PROVIDER=coingecko` for live data.
- **Liquidity fallback.** With no soft conditions, `final_score` is `null`; the engine falls back to liquidity and adds `ranking_fallback_liquidity` to `warnings`.
- **Market cap may be unknown.** `market_cap_usd` is `null` for unverified tokens; FDV is shown separately and is never substituted for market cap.
- **`/api/v1/health` is service-protected.** The web UI gets health/budget via the agents proxy (`/api/health`); direct browser calls to orchestrator `/api/v1/health` require the service token.

## Video demo



https://github.com/user-attachments/assets/56ec7101-0ecc-44f8-90f6-078496192206



## Built during the hackathon

Everything in this repository and in `sol-core` was built from December 1, 2026.

## Limitations

- Historical outcomes cover pools CoinGecko currently returns; dead or delisted pools may be missing, so outcomes can be biased upward.
- Match scores measure similarity to your query. They are **not** a probability of price increase.
- The pool inspector chart supports timeframe switching and shows total volume; buy/sell volume split and individual trades are future work.
- Chat follow-ups preserve the current match list, but they rely on agent tool choice (search vs `get_pool`) and may still trigger a new search when the question changes search criteria.
- Attestations run on Solana devnet by default.

## Attribution & license

Market data by [CoinGecko](https://www.coingecko.com/en/api). MIT, see [LICENSE](LICENSE).
