import { useCallback, useState } from "react"

import { streamChat } from "../api/agents"
import type { ChatContext, ChatMessage, SearchSummary } from "../types"

let messageSequence = 0

function nextMessageId(): string {
  messageSequence += 1
  return `m${Date.now()}-${messageSequence}`
}

export function useChat() {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [summary, setSummary] = useState<SearchSummary | null>(null)
  const [status, setStatus] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [chatSessionId, setChatSessionId] = useState<string | null>(null)

  const send = useCallback(
    async (raw: string, context?: ChatContext) => {
      const message = raw.trim()
      if (!message || busy) return

      setBusy(true)
      setError(null)
      setStatus("Understanding your request")
      setMessages((current) => [...current, { id: nextMessageId(), role: "user", text: message }])

      try {
        await streamChat(
          message,
          {
            onStatus: (event) => setStatus(event.message),
            onAnswer: (text) =>
              setMessages((current) => [
                ...current,
                { id: nextMessageId(), role: "assistant", text },
              ]),
            onResult: (result) => {
              if (result !== null) setSummary(result)
            },
          },
          { context, chatSessionId, onChatSession: setChatSessionId },
        )
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : String(cause))
      } finally {
        setBusy(false)
        setStatus(null)
      }
    },
    [busy, chatSessionId],
  )

  return { messages, summary, status, error, busy, send, chatSessionId }
}
