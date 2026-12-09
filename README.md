# SolanaScope

**Search Solana tokens by behavior, then share findings anyone can verify.**

SolanaScope is a research tool for on-chain analysts and crypto writers. Type what you're looking for ("tokens where 1h volume tripled but price barely moved, liquidity above $50k"), check and edit how it was interpreted, and get ranked matches where every number is explained. Then turn a finding into a share card whose contents are hash-attested on Solana, so readers can verify it wasn't edited after the fact.

> Built for the CoinGecko × Superteam **Long Tail** hackathon — track **Analytics, Data & Media**. 🚧 Work in progress.

- **Live app:** _TBD_
- **Demo video (≤ 3 min):** _TBD_
- **Engine:** [`sol-core`](https://github.com/NIkOS-0/sol-core) (MIT), our open-source behavioral search library built during this hackathon

## Features

- **Natural-language behavioral search.** An LLM compiles your text into a validated query DSL. You see every interpreted condition, the assumptions made and anything unsupported, and you can edit before running.
- **Explainable results.** For each token: every condition with its actual value, source and timestamp; data coverage; the full search cascade, including what was excluded and why.
- **Pattern search with overlay.** Match chart shapes (double bottom, accumulation, breakout, ...) on 5m/15m/1h candles with z-normalized DTW. The matched window is drawn over the chart.
- **What happened next.** Historical matches of the same pattern across Solana pools, with forward returns at +4h/+24h/+72h, quantiles and drawdowns. No look-ahead, an honest "not enough data" state, and an explicit survivorship-bias note.
- **Verifiable share cards.** Snapshot a result → sha256 → sign a Memo transaction (`solanascope:v1:<sha256>`) with your wallet → shareable page and X card showing "Attested at slot X by ...". Anyone can recompute the hash in the browser.
- **Daily Solana Behavior Report.** Six behavioral scenarios run every day, published as a page plus a ready-to-post X thread.

## How CoinGecko API is used

- `/onchain/pools/megafilter` (Solana) → the searchable universe and all snapshot metrics (price, market cap, FDV, liquidity, volumes, price changes, buys/sells, buyers/sellers, pool age).
- `/onchain/networks/solana/pools/{address}/ohlcv/{timeframe}` → indicators, pattern matching, charts and historical outcomes.
- Every value shown in the UI comes from these endpoints (or is computed from them), labelled with its source and timestamp. Attribution appears on every data widget.

## How Solana is used

- **Memo-program attestation:** the user signs a transaction with the SPL Memo program carrying the snapshot's sha256. The backend verifies it via `getTransaction` (signer, slot, memo, success) and the share page links to the explorer.
- **On-chain market data:** all searched assets are Solana SPL / Token-2022 tokens and their DEX pools, identified by mint and pool address.

## Setup

```bash
# backend
cd backend
python -m venv .venv && . .venv/bin/activate
pip install -e ../../sol-core -e ".[dev]"   # or: pip install "sol-core @ git+https://github.com/NIkOS-0/sol-core@v0.1.0"
cp .env.example .env                         # COINGECKO_API_KEY, LLM_*, PUBLIC_BASE_URL, SOLANA_CLUSTER
uvicorn lens.app:app --reload

# web
cd ../web
npm install
npm run dev            # VITE_MOCK=1 npm run dev to run on sample data
```

Docker: `docker compose up -d` (see `docker-compose.yml`).

## Screenshots

_TBD: 2–4 screenshots / GIFs_

## Built during the hackathon

Everything in this repository and in `sol-core` was built from December 1, 2026.

## Limitations

- Historical outcomes cover pools CoinGecko currently returns; dead or delisted pools may be missing, so outcomes can be biased upward.
- Match scores measure similarity to your query. They are **not** a probability of price increase.
- Attestations run on Solana devnet by default.

## Attribution & license

Market data by [CoinGecko](https://www.coingecko.com/en/api). MIT, see [LICENSE](LICENSE).
