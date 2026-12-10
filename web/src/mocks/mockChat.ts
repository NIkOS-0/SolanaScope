import type { ChatHandlers, SearchSummary } from "../types"

const MOCK_ANSWER = `Found 2 tokens matching a quiet, low-volatility profile with decent liquidity and a pool younger than 300 hours:

1. STRN (STRN / SOL) on pumpswap — pool age ~4.6 h, liquidity $159,664.52, volatility 5.99%.
2. FUNNY (FUNNY / SOL) on pumpswap — pool age ~179.0 h, liquidity $41,377.48, volatility 4.40%.

Data: CoinGecko. Not financial advice.`

const MOCK_SUMMARY: SearchSummary = {
  count: 2,
  as_of: new Date().toISOString(),
  universe_as_of: new Date().toISOString(),
  data_sources: ["coingecko:megafilter", "coingecko:ohlcv"],
  warnings: ["ranking_fallback_liquidity"],
  not_evaluated_budget: 0,
  stages: [
    { name: "universe", count: 100 },
    { name: "data_available", count: 100 },
    { name: "hard_snapshot", count: 26 },
    { name: "soft_snapshot_prerank", count: 26 },
    { name: "ohlcv_fetch", count: 26 },
    { name: "hard_series", count: 4 },
    { name: "pattern_prefilter", count: 4 },
    { name: "pattern_exact", count: 4 },
    { name: "ranked", count: 2 },
  ],
  matches: [
    {
      pool_address: "ArsSEdX1AWsu2cR51F4RHTcg45MPowLEuoqHmFHpDtwW",
      symbol: "STRN",
      name: "STRN / SOL",
      dex: "pumpswap",
      status: "match",
      final_score: null,
      data_coverage: 1,
      key_metrics: {
        price_usd: 0.0002268629707,
        market_cap_usd: null,
        fdv_usd: 226862.970677216,
        liquidity_usd: 159664.5177,
        volume_usd_h24: 26409458.0982192,
        buys_h24: 37527,
        sells_h24: 31507,
      },
      conditions: [
        {
          metric: "liquidity_usd",
          op: "gt",
          value: 10000,
          value2: null,
          actual: 159664.5177,
          status: "pass",
          unit: "usd",
          required: true,
        },
        {
          metric: "pool_age_hours",
          op: "lt",
          value: 300,
          value2: null,
          actual: 4.616887038333333,
          status: "pass",
          unit: "hours",
          required: true,
        },
        {
          metric: "volatility_pct",
          op: "lt",
          value: 10,
          value2: null,
          actual: 5.988927544583132,
          status: "pass",
          unit: "pct",
          required: true,
        },
        {
          metric: "max_drawdown_pct",
          op: "lt",
          value: 25,
          value2: null,
          actual: 0,
          status: "pass",
          unit: "pct",
          required: true,
        },
      ],
      patterns: [],
    },
    {
      pool_address: "DNbigxWkHfPoV3e2VXgdAFD1vNHu1tkhNB7qBxYAUFgc",
      symbol: "FUNNY",
      name: "FUNNY / SOL",
      dex: "pumpswap",
      status: "match",
      final_score: null,
      data_coverage: 1,
      key_metrics: {
        price_usd: 0.0004050588638,
        market_cap_usd: 390981.382841397,
        fdv_usd: 390981.382841397,
        liquidity_usd: 41377.4763,
        volume_usd_h24: 39791.2877546042,
        buys_h24: 43377,
        sells_h24: 42180,
      },
      conditions: [
        {
          metric: "liquidity_usd",
          op: "gt",
          value: 10000,
          value2: null,
          actual: 41377.4763,
          status: "pass",
          unit: "usd",
          required: true,
        },
        {
          metric: "pool_age_hours",
          op: "lt",
          value: 300,
          value2: null,
          actual: 179.02049814944442,
          status: "pass",
          unit: "hours",
          required: true,
        },
        {
          metric: "volatility_pct",
          op: "lt",
          value: 10,
          value2: null,
          actual: 4.395350043353549,
          status: "pass",
          unit: "pct",
          required: true,
        },
        {
          metric: "max_drawdown_pct",
          op: "lt",
          value: 25,
          value2: null,
          actual: -13.177317832094914,
          status: "pass",
          unit: "pct",
          required: true,
        },
      ],
      patterns: [],
    },
  ],
}

const sleep = (milliseconds: number) => new Promise<void>((resolve) => setTimeout(resolve, milliseconds))

export async function mockStreamChat(_message: string, handlers: ChatHandlers): Promise<void> {
  handlers.onStatus?.({ phase: "start", message: "understanding your request" })
  await sleep(450)
  handlers.onStatus?.({ phase: "tool", message: "assistant: find_matching_tokens" })
  await sleep(650)
  handlers.onStatus?.({ phase: "tool", message: "data agent: list_metrics" })
  await sleep(550)
  handlers.onStatus?.({ phase: "tool", message: "data agent: execute_search" })
  await sleep(850)
  handlers.onStatus?.({ phase: "data", message: "data ready" })
  await sleep(250)
  handlers.onAnswer?.(MOCK_ANSWER)
  handlers.onResult?.(MOCK_SUMMARY)
}
