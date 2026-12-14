import { mockStreamChat } from "../mocks/mockChat"
import type { ChatContext, ChatHandlers, SearchSummary } from "../types"
import { apiConfig } from "./client"

const baseUrl = (import.meta.env.VITE_AGENTS_URL ?? "http://localhost:8787").replace(/\/+$/, "")
const useMock = import.meta.env.VITE_MOCK === "true" || import.meta.env.VITE_MOCK === "1"

export const agentsConfig = { baseUrl, useMock }

export interface ChatStreamOptions {
  signal?: AbortSignal
  context?: ChatContext
  chatSessionId?: string | null
  onChatSession?: (id: string) => void
}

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
  options?: ChatStreamOptions,
): Promise<void> {
  if (agentsConfig.useMock) {
    await mockStreamChat(message, handlers)
    return
  }

  let response: Response
  try {
    // In production the backend proxies the agents and owns auth, history and quotas.
    response = await fetch(`${apiConfig.baseUrl}/api/chat`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message,
        context: options?.context,
        chat_session_id: options?.chatSessionId ?? undefined,
      }),
      signal: options?.signal,
    })
  } catch (cause) {
    if (options?.signal?.aborted) throw cause
    throw new Error(`Cannot reach the server at ${apiConfig.baseUrl}.`)
  }

  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as { detail?: string; message?: string; error?: string } | null
    throw new Error(payload?.detail ?? payload?.message ?? payload?.error ?? `Request failed with status ${response.status}`)
  }

  const chatId = response.headers.get("X-Chat-Session-Id")
  if (chatId) options?.onChatSession?.(chatId)

  if (!response.body) throw new Error("The server did not return a stream.")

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
