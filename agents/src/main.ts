import "dotenv/config"

import express, { type NextFunction, type Request, type Response } from "express"

import { config } from "./config"
import { friendlyFailureMessage } from "./errors"
import { BusyError, runTurn } from "./gateway"
import { hasLlmKey } from "./llm-client"
import { createOrchestrator } from "./orchestrator"
import { Semaphore } from "./semaphore"

const POOL_TIMEFRAMES = new Set(["1m", "5m", "15m", "1h", "4h", "1d"])

process.on("unhandledRejection", (reason) => {
  console.error("[agents] unhandledRejection:", reason)
})

process.on("uncaughtException", (error) => {
  console.error("[agents] uncaughtException:", error)
})

const orchestrator = createOrchestrator()
const turnSlots = new Semaphore(config.maxConcurrentUsers)

const app = express()
app.disable("x-powered-by")
app.use(express.json({ limit: "1mb" }))

if (config.allowedOrigin) {
  app.use((req, res, next) => {
    res.setHeader("Access-Control-Allow-Origin", config.allowedOrigin)
    res.setHeader("Vary", "Origin")
    res.setHeader("Access-Control-Allow-Headers", "Content-Type")
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
    if (req.method === "OPTIONS") {
      res.sendStatus(204)
      return
    }
    next()
  })
}

function requireServiceAuth(req: Request, res: Response, next: NextFunction) {
  if (!config.serviceToken) {
    res.status(503).json({ error: "service_token_not_configured" })
    return
  }
  if (req.header("X-Service-Token") !== config.serviceToken) {
    res.status(401).json({ error: "unauthorized" })
    return
  }
  next()
}

function requireUser(req: Request, res: Response, next: NextFunction) {
  const userId = (req.header("X-User-Id") ?? "").trim()
  if (!userId) {
    res.status(400).json({ error: "user_id_required" })
    return
  }
  res.locals.userId = userId
  next()
}

app.get("/healthz", (_req, res) => {
  res.json({
    status: "ok",
    llm: { provider: config.llmProvider, model: config.model, key: hasLlmKey() },
  })
})

app.use("/api", requireServiceAuth)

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

app.post("/api/chat", requireUser, async (req, res) => {
  const message = typeof req.body?.message === "string" ? req.body.message.trim() : ""
  const context = parseChatContext(req.body?.context)
  if (!message) {
    res.status(400).json({ error: "message_required" })
    return
  }
  if (!hasLlmKey()) {
    res.status(503).json({
      error: "llm_key_missing",
      message: "Set OPENROUTER_API_KEY (or GEMINI_API_KEY) in agents/.env to enable inference.",
    })
    return
  }

  const userId = String(res.locals.userId)
  const release = await turnSlots.acquire().catch(() => null)
  if (!release) {
    res.status(429).json({ error: "busy", message: "The assistant is at capacity. Try again shortly." })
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
    const result = await runTurn(userId, message, (event) => send("status", event), context)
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
    release()
    res.end()
  }
})

app.listen(config.port, () => {
  console.log(
    `[agents] listening on :${config.port} llm=${config.llmProvider} model=${config.model} orchestrator=${config.orchestratorUrl}`,
  )
  if (!hasLlmKey()) {
    console.warn("[agents] LLM API key is not set - inference will fail until you add it")
  }
  if (!config.serviceToken) {
    console.warn("[agents] SERVICE_TOKEN is not set - /api requests will be rejected")
  }
})
