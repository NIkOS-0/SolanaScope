import { config } from "./config"
import { createGeminiClient } from "./gemini-client"
import type { ChatContextMatch } from "./gateway"
import type { ProgressEvent } from "./runtime"

interface PoolPayload {
  snapshot?: Record<string, unknown>
  ohlcv?: { timeframe?: string; ts?: number[]; close?: number[]; volume?: number[] } | null
}

function pickSnapshot(snapshot: Record<string, unknown> | undefined): Record<string, unknown> | null {
  if (!snapshot) return null
  const keys = [
    "pool_address",
    "symbol",
    "name",
    "dex",
    "price_usd",
    "market_cap_usd",
    "fdv_usd",
    "liquidity_usd",
    "volume_usd",
    "price_change_pct",
    "buys",
    "sells",
    "buyers",
    "sellers",
    "pool_created_at",
    "as_of",
    "base_token_mint",
    "quote_token_mint",
  ]
  const out: Record<string, unknown> = {}
  for (const key of keys) if (key in snapshot) out[key] = snapshot[key]
  return out
}

function ohlcvSummary(ohlcv: PoolPayload["ohlcv"]): Record<string, unknown> | null {
  if (!ohlcv || !Array.isArray(ohlcv.ts) || ohlcv.ts.length === 0) return null
  const close = Array.isArray(ohlcv.close) ? ohlcv.close.filter((v): v is number => typeof v === "number") : []
  const volume = Array.isArray(ohlcv.volume) ? ohlcv.volume.filter((v): v is number => typeof v === "number") : []
  const first = close[0]
  const last = close[close.length - 1]
  const change = typeof first === "number" && typeof last === "number" && first !== 0 ? ((last - first) / first) * 100 : null
  const volSum = volume.length > 0 ? volume.reduce((a, b) => a + b, 0) : null
  return {
    timeframe: ohlcv.timeframe ?? null,
    candles: ohlcv.ts.length,
    close_first: first ?? null,
    close_last: last ?? null,
    close_change_pct_over_window: change,
    volume_sum: volSum,
    last_ts: ohlcv.ts[ohlcv.ts.length - 1] ?? null,
  }
}

export async function answerFollowup(args: {
  message: string
  target: ChatContextMatch
  pool: PoolPayload | null
  poolError?: string | null
  extraTargets?: Array<{ target: ChatContextMatch; pool: PoolPayload | null; poolError?: string | null }>
  emit?: (event: ProgressEvent) => void
}): Promise<string> {
  const { message, target, pool, poolError, extraTargets, emit } = args
  emit?.({ phase: "data", message: "loading pool details" })

  const apiKey = process.env.GEMINI_API_KEY
  if (!apiKey) {
    const snap = pool?.snapshot as any
    if (snap) {
      return `No LLM key configured for a narrative answer, but here is the pool data for ${snap.symbol ?? target.symbol} (${snap.name ?? target.name}): price ${snap.price_usd ?? "unknown"} USD, liquidity ${snap.liquidity_usd ?? "unknown"} USD, market cap ${snap.market_cap_usd ?? "unknown"}, FDV ${snap.fdv_usd ?? "unknown"}. Data: CoinGecko`
    }
    return `Unable to answer follow-up: GEMINI_API_KEY is not set and pool data could not be formatted.`
  }

  const client = createGeminiClient(config.openaiCompatBaseUrl, apiKey)
  const payload = {
    question: message,
    targets: [
      {
        target,
        pool_snapshot: pickSnapshot(pool?.snapshot),
        ohlcv_summary: ohlcvSummary(pool?.ohlcv),
        pool_error: poolError ?? null,
      },
      ...(extraTargets ?? []).map((item) => ({
        target: item.target,
        pool_snapshot: pickSnapshot(item.pool?.snapshot),
        ohlcv_summary: ohlcvSummary(item.pool?.ohlcv),
        pool_error: item.poolError ?? null,
      })),
    ],
  }

  const system = `You are SolanaScope, a concise crypto research assistant.
Answer the user's follow-up question about a specific Solana pool/token using ONLY the JSON facts provided.
Rules:
- Do not run or suggest a new search. Do not replace the match list.
- Do not invent numbers. If a value is null/missing, say "unknown".
- Keep market cap and FDV distinct.
- If pool_error is present, explain briefly and answer with what is available.
- Be specific and concrete. 1-6 short lines max.
- End with "Data: CoinGecko". Add "Not financial advice." when giving market interpretation.`

  emit?.({ phase: "answer", message: "summarizing token details" })
  const completion = await client.chat.completions.create({
    model: config.model,
    temperature: 0.2,
    messages: [
      { role: "system", content: system },
      { role: "user", content: JSON.stringify(payload) },
    ],
  })

  const text = completion.choices?.[0]?.message?.content?.trim()
  if (text) return text

  const snap = (pool?.snapshot ?? {}) as Record<string, unknown>
  const symbol = String(snap.symbol ?? target.symbol ?? "Token")
  return `${symbol}: price ${String(snap.price_usd ?? "unknown")} USD, liquidity ${String(snap.liquidity_usd ?? "unknown")} USD, 24h volume ${(snap.volume_usd as any)?.h24 ?? "unknown"} USD. Data: CoinGecko`
}
