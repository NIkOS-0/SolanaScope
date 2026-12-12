import "dotenv/config"

import express from "express"

import { config } from "./config"
import { friendlyFailureMessage } from "./errors"
import { BusyError, runTurn } from "./gateway"
import { orchestrator } from "./orchestrator"
import { resolveRuntime } from "./runtime"

const POOL_TIMEFRAMES = new Set(["1m", "5m", "15m", "1h", "4h", "1d"])

process.on("unhandledRejection", (reason) => {
  console.error("[agents] unhandledRejection:", reason)
  try {
    const state = resolveRuntime().state
    if (state.pendingRequest) {
      const pending = state.pendingRequest
      state.pendingRequest = undefined
      pending.resolve(JSON.stringify({ error: "inference_failed", detail: friendlyFailureMessage(reason) }))
    }
    if (state.pendingAnswer) {
      const pending = state.pendingAnswer
      state.pendingAnswer = undefined
      pending.resolve(friendlyFailureMessage(reason))
    }
  } catch {
    // runtime not initialized yet; nothing to resolve
  }
})

process.on("uncaughtException", (error) => {
  console.error("[agents] uncaughtException:", error)
})

const app = express()
app.use(express.json({ limit: "1mb" }))
app.use((req, res, next) => {
  res.setHeader("Access-Control-Allow-Origin", "*")
  res.setHeader("Access-Control-Allow-Headers", "Content-Type")
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
  if (req.method === "OPTIONS") {
    res.sendStatus(204)
    return
  }
  next()
})

app.get("/healthz", (_req, res) => {
  res.json({
    status: "ok",
    model: config.model,
    geminiKey: Boolean(process.env.GEMINI_API_KEY),
  })
})

app.get("/api/health", async (_req, res) => {
  try {
    const result = await orchestrator.getHealth()
    if (result.ok) {
      res.json(result.data)
      return
    }
    res.status(result.status).json({
      error: "orchestrator_unavailable",
      message: "Unable to load orchestrator health.",
      detail: result.detail,
    })
  } catch (error) {
    console.error("[agents] health request failed:", error)
    res.status(502).json({ error: "orchestrator_unavailable", message: "Unable to load orchestrator health." })
  }
})

app.get("/api/pools/:address", async (req, res) => {
  const address = req.params.address?.trim() ?? ""
  if (!address) {
    res.status(400).json({ error: "address_required" })
    return
  }

  const tfQuery = req.query.tf
  if (tfQuery !== undefined && typeof tfQuery !== "string") {
    res.status(400).json({ error: "invalid_timeframe", allowed: [...POOL_TIMEFRAMES] })
    return
  }
  const tf = (tfQuery ?? "1h").trim()
  if (!POOL_TIMEFRAMES.has(tf)) {
    res.status(400).json({ error: "invalid_timeframe", allowed: [...POOL_TIMEFRAMES] })
    return
  }

  try {
    const result = await orchestrator.getPoolResult(address, tf)
    if (result.ok) {
      res.json(result.data)
      return
    }
    if (result.status === 404) {
      res.status(404).json({ error: "pool_not_found", message: "Pool not found." })
      return
    }
    if (result.status === 429) {
      res.status(429).json({
        error: "budget_exhausted",
        message: "Market data is temporarily unavailable. Try again shortly.",
      })
      return
    }
    if (result.status === 503) {
      res.status(503).json({
        error: "data_unavailable",
        message: "Market data is not ready yet. Try again shortly.",
      })
      return
    }
    console.error(`[agents] pool ${address} failed with ${result.status}:`, result.detail)
    res.status(502).json({ error: "pool_unavailable", message: "Unable to load pool data." })
  } catch (error) {
    console.error(`[agents] pool ${address} request failed:`, error)
    res.status(502).json({ error: "pool_unavailable", message: "Unable to load pool data." })
  }
})

function parseChatContext(value: unknown): { selected?: { pool_address: string; symbol: string; name: string; dex: string }; matches?: Array<{ pool_address: string; symbol: string; name: string; dex: string }> } | undefined {
  if (typeof value !== "object" || value === null) return undefined
  const raw = value as Record<string, unknown>
  const parseMatch = (v: unknown) => {
    if (typeof v !== "object" || v === null) return undefined
    const m = v as Record<string, unknown>
    const pool_address = typeof m.pool_address === "string" ? m.pool_address : ""
    if (!pool_address) return undefined
    return {
      pool_address,
      symbol: typeof m.symbol === "string" ? m.symbol : "",
      name: typeof m.name === "string" ? m.name : "",
      dex: typeof m.dex === "string" ? m.dex : "",
    }
  }
  const selected = parseMatch(raw.selected) ?? undefined
  const matches = Array.isArray(raw.matches)
    ? raw.matches.map(parseMatch).filter((m): m is NonNullable<typeof m> => Boolean(m)).slice(0, 8)
    : undefined
  if (!selected && (!matches || matches.length === 0)) return undefined
  return { selected, matches }
}

app.post("/api/chat", async (req, res) => {
  const message = typeof req.body?.message === "string" ? req.body.message.trim() : ""
  const context = parseChatContext(req.body?.context)
  if (!message) {
    res.status(400).json({ error: "message_required" })
    return
  }
  if (!process.env.GEMINI_API_KEY) {
    res.status(503).json({
      error: "gemini_key_missing",
      message: "Set GEMINI_API_KEY in agents/.env to enable inference.",
    })
    return
  }

  res.status(200)
  res.setHeader("Content-Type", "text/event-stream")
  res.setHeader("Cache-Control", "no-cache, no-transform")
  res.setHeader("Connection", "keep-alive")
  res.flushHeaders()

  const send = (event: string, data: unknown) => {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
  }

  try {
    const result = await runTurn(message, (event) => send("status", event), context)
    send("answer", { text: result.answer })
    send("result", { summary: result.summary })
    send("done", {})
  } catch (error) {
    if (error instanceof BusyError) {
      send("error", { error: "busy", message: "Another request is in progress. Try again shortly." })
    } else {
      send("error", { error: "internal", message: friendlyFailureMessage(error) })
    }
  } finally {
    res.end()
  }
})

app.listen(config.port, () => {
  console.log(
    `[agents] listening on :${config.port} model=${config.model} orchestrator=${config.orchestratorUrl}`,
  )
  if (!process.env.GEMINI_API_KEY) {
    console.warn("[agents] GEMINI_API_KEY is not set - inference will fail until you add it")
  }
})
