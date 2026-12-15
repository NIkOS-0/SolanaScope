import { useCallback, useEffect, useRef, useState } from "react"

import { agentsConfig, streamChat } from "../api/agents"
import { ApiError } from "../api/client"
import { historyApi } from "../api/history"
import { toChatMessages } from "../lib/chatHistory"
import type { ChatContext, ChatMessage, ChatSessionMeta, SearchSummary } from "../types"

let messageSequence = 0

const ACTIVE_CHAT_KEY = "ss_active_chat"

function nextMessageId(): string {
  messageSequence += 1
  return `m${Date.now()}-${messageSequence}`
}

function readActiveChat(): string | null {
  try {
    return localStorage.getItem(ACTIVE_CHAT_KEY)
  } catch {
    return null
  }
}

function rememberActiveChat(id: string | null): void {
  try {
    if (id) localStorage.setItem(ACTIVE_CHAT_KEY, id)
    else localStorage.removeItem(ACTIVE_CHAT_KEY)
  } catch {
    // storage unavailable (private mode); history restore is best effort
  }
}

export function useChat() {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [summary, setSummary] = useState<SearchSummary | null>(null)
  const [status, setStatus] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [chatSessionId, setChatSessionId] = useState<string | null>(null)
  const [loadingHistory, setLoadingHistory] = useState(false)
  const [sessions, setSessions] = useState<ChatSessionMeta[]>([])
  const restoreSeq = useRef(0)

  const refreshSessions = useCallback(async () => {
    try {
      setSessions(await historyApi.listSessions())
    } catch {
      // listing is best effort; auth errors are handled by the route guard
    }
  }, [])

  const restore = useCallback(async (id: string) => {
    const seq = ++restoreSeq.current
    setLoadingHistory(true)
    setError(null)
    try {
      const [detail, stored] = await Promise.all([historyApi.getSession(id), historyApi.getMessages(id)])
      if (seq !== restoreSeq.current) return
      setChatSessionId(detail.id)
      setSummary(detail.latest_summary)
      setMessages(toChatMessages(stored))
      rememberActiveChat(detail.id)
    } catch (cause) {
      if (seq !== restoreSeq.current) return
      if (cause instanceof ApiError && cause.status === 404) {
        rememberActiveChat(null)
      } else {
        setError(cause instanceof Error ? cause.message : "Unable to restore conversation.")
      }
    } finally {
      if (seq === restoreSeq.current) setLoadingHistory(false)
    }
  }, [])

  useEffect(() => {
    if (agentsConfig.useMock) return
    void refreshSessions()
    const stored = readActiveChat()
    if (stored) void restore(stored)
  }, [refreshSessions, restore])

  const newChat = useCallback(() => {
    if (busy) return
    restoreSeq.current += 1
    setMessages([])
    setSummary(null)
    setChatSessionId(null)
    setError(null)
    rememberActiveChat(null)
  }, [busy])

  const openChat = useCallback(
    (id: string) => {
      if (busy || id === chatSessionId) return
      void restore(id)
    },
    [busy, chatSessionId, restore],
  )

  const deleteChat = useCallback(
    async (id: string) => {
      if (busy) return
      try {
        await historyApi.deleteSession(id)
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : "Unable to delete conversation.")
        return
      }
      if (id === chatSessionId) {
        restoreSeq.current += 1
        setMessages([])
        setSummary(null)
        setChatSessionId(null)
        rememberActiveChat(null)
      }
      void refreshSessions()
    },
    [busy, chatSessionId, refreshSessions],
  )

  const send = useCallback(
    async (raw: string, context?: ChatContext) => {
      const message = raw.trim()
      if (!message || busy || loadingHistory) return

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
          {
            context,
            chatSessionId,
            onChatSession: (id) => {
              setChatSessionId(id)
              rememberActiveChat(id)
            },
          },
        )
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : String(cause))
      } finally {
        setBusy(false)
        setStatus(null)
        void refreshSessions()
      }
    },
    [busy, chatSessionId, loadingHistory, refreshSessions],
  )

  return {
    messages,
    summary,
    status,
    error,
    busy,
    send,
    chatSessionId,
    loadingHistory,
    sessions,
    newChat,
    openChat,
    deleteChat,
  }
}
