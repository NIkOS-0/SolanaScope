import { useEffect, useRef, useState, type KeyboardEvent } from "react"

import type { ChatMessage } from "../types"
import { MarkdownText } from "./MarkdownText"

const SUGGESTIONS = [
  "Find a quiet token with low volatility and decent liquidity.",
  "Show tokens with big volume but price barely moved over the last hour.",
  "Find a pool newer than 300 hours with liquidity above $10k.",
]

interface ChatPanelProps {
  messages: ChatMessage[]
  busy: boolean
  status: string | null
  error: string | null
  onSend: (message: string) => void
}

export function ChatPanel({ messages, busy, status, error, onSend }: ChatPanelProps) {
  const [input, setInput] = useState("")
  const textareaRef = useRef<HTMLTextAreaElement | null>(null)
  const endRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" })
  }, [messages, status])

  const submit = () => {
    const text = input.trim()
    if (!text || busy) return
    onSend(text)
    setInput("")
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault()
      submit()
    }
  }

  const applySuggestion = (suggestion: string) => {
    setInput(suggestion)
    textareaRef.current?.focus()
  }

  return (
    <section className="panel chat-panel" aria-label="Chat with SolanaScope">
      <div className="messages" role="log" aria-live="polite">
        {messages.length === 0 && (
          <div className="empty-chat">
            <h2>Describe the token behavior you want.</h2>
            <p className="muted">
              The agents turn plain English into a structured search over Solana pools, then explain the
              matches with real market data.
            </p>
          </div>
        )}

        {messages.map((message) => (
          <article key={message.id} className={`message message-${message.role}`}>
            <span className="message-role">{message.role === "user" ? "You" : "SolanaScope"}</span>
            <p>{message.role === "assistant" ? <MarkdownText text={message.text} /> : message.text}</p>
          </article>
        ))}

        {busy && (
          <div className="status-line" aria-live="polite">
            <span className="spinner" aria-hidden="true" />
            <span>{status ?? "Working…"}</span>
          </div>
        )}

        <div ref={endRef} />
      </div>

      {error && (
        <div className="error-banner" role="alert">
          {error}
        </div>
      )}

      {messages.length === 0 && (
        <div className="suggestions">
          <span className="muted">Try an example:</span>
          {SUGGESTIONS.map((suggestion) => (
            <button
              key={suggestion}
              type="button"
              className="chip"
              onClick={() => applySuggestion(suggestion)}
              disabled={busy}
            >
              {suggestion}
            </button>
          ))}
        </div>
      )}

      <div className="composer">
        <textarea
          ref={textareaRef}
          value={input}
          onChange={(event) => setInput(event.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="e.g. tokens with rising volume but flat price over the last hour"
          rows={3}
          aria-label="Describe the token behavior"
        />
        <div className="composer-actions">
          <span className="hint">Enter to send · Shift+Enter for a new line</span>
          <button type="button" onClick={submit} disabled={busy || !input.trim()}>
            {busy ? "Searching…" : "Search"}
          </button>
        </div>
      </div>
    </section>
  )
}
