import { mockStreamChat } from "../mocks/mockChat"
import type { ChatContext, ChatHandlers, SearchSummary } from "../types"

const baseUrl = (import.meta.env.VITE_AGENTS_URL ?? "http://localhost:8787").replace(/\/+$/, "")
const useMock = import.meta.env.VITE_MOCK === "true" || import.meta.env.VITE_MOCK === "1"

export const agentsConfig = { baseUrl, useMock }

interface StreamPayload {
  phase?: string
  message?: string
  text?: string
  summary?: SearchSummary | null
  error?: string
}

export async function streamChat(
  message: string,
  handlers: ChatHandlers,
  options?: { signal?: AbortSignal; context?: ChatContext },
): Promise<void> {
  if (agentsConfig.useMock) {
    await mockStreamChat(message, handlers)
    return
  }

  let response: Response
  try {
    response = await fetch(`${agentsConfig.baseUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message, context: options?.context }),
      signal: options?.signal,
    })
  } catch (cause) {
    if (options?.signal?.aborted) throw cause
    throw new Error(`Cannot reach the agents server at ${agentsConfig.baseUrl}. Is it running?`)
  }

  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as { message?: string; error?: string } | null
    throw new Error(payload?.message ?? payload?.error ?? `Request failed with status ${response.status}`)
  }

  if (!response.body) throw new Error("The agents server did not return a stream.")

  await readSse(response.body, handlers)
}

async function readSse(body: ReadableStream<Uint8Array>, handlers: ChatHandlers): Promise<void> {
  const reader = body.getReader()
  const decoder = new TextDecoder()
  let buffer = ""

  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break

      buffer += decoder.decode(value, { stream: true })
      buffer = buffer.replace(/\r\n/g, "\n")

      let boundary = buffer.indexOf("\n\n")
      while (boundary !== -1) {
        dispatchSse(buffer.slice(0, boundary), handlers)
        buffer = buffer.slice(boundary + 2)
        boundary = buffer.indexOf("\n\n")
      }
    }

    buffer += decoder.decode()
    if (buffer.trim()) dispatchSse(buffer, handlers)
  } catch (cause) {
    await reader.cancel().catch(() => undefined)
    throw cause
  } finally {
    reader.releaseLock()
  }
}

function dispatchSse(raw: string, handlers: ChatHandlers): void {
  let event = "message"
  let data = ""

  for (const line of raw.split("\n")) {
    if (line.startsWith("event:")) event = line.slice(6).trim()
    else if (line.startsWith("data:")) data += line.slice(5).trimStart()
  }

  if (!data) return

  const payload = JSON.parse(data) as StreamPayload

  if (event === "status") {
    handlers.onStatus?.({ phase: payload.phase ?? "", message: payload.message ?? "" })
  } else if (event === "answer") {
    handlers.onAnswer?.(payload.text ?? "")
  } else if (event === "result") {
    handlers.onResult?.(payload.summary ?? null)
  } else if (event === "error") {
    throw new Error(payload.message ?? payload.error ?? "The agents reported an error.")
  }
}
