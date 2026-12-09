import "dotenv/config"

import express from "express"

import { config } from "./config"
import { BusyError, runTurn } from "./gateway"
import { resolveRuntime } from "./runtime"

function failureMessage(reason: unknown): string {
  const text = reason instanceof Error ? reason.message : String(reason)
  if (/API key not valid|API_KEY_INVALID|unauthorized|401|403/i.test(text)) {
    return "LLM authentication failed. Check GEMINI_API_KEY in agents/.env."
  }
  if (/429|quota|rate.?limit|RESOURCE_EXHAUSTED/i.test(text)) {
    return "Gemini rate limit or quota reached. Please retry in a moment."
  }
  return "The agents hit an error while processing the request. Please try again."
}

process.on("unhandledRejection", (reason) => {
  console.error("[agents] unhandledRejection:", reason)
  try {
    const state = resolveRuntime().state
    if (state.pendingRequest) {
      const pending = state.pendingRequest
      state.pendingRequest = undefined
      pending.resolve(JSON.stringify({ error: "inference_failed", detail: failureMessage(reason) }))
    }
    if (state.pendingAnswer) {
      const pending = state.pendingAnswer
      state.pendingAnswer = undefined
      pending.resolve(failureMessage(reason))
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

app.post("/api/chat", async (req, res) => {
  const message = typeof req.body?.message === "string" ? req.body.message.trim() : ""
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
    const result = await runTurn(message, (event) => send("status", event))
    send("answer", { text: result.answer })
    send("result", { summary: result.summary })
    send("done", {})
  } catch (error) {
    if (error instanceof BusyError) {
      send("error", { error: "busy", message: "Another request is in progress. Try again shortly." })
    } else {
      send("error", { error: "internal", message: error instanceof Error ? error.message : String(error) })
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
