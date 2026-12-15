import { useCallback, useEffect, useState } from "react"

import { agentsConfig } from "../api/agents"
import { getHealth } from "../api/health"
import { useAuth } from "../auth/AuthProvider"
import { ChatPanel } from "../components/ChatPanel"
import { HistoryMenu } from "../components/HistoryMenu"
import { PoolInspector } from "../components/PoolInspector"
import { ResultsPanel } from "../components/ResultsPanel"
import { formatDateTime } from "../format"
import { useChat } from "../hooks/useChat"
import { useUsage } from "../hooks/useUsage"
import type { HealthStatus } from "../types"

export function ChatPage() {
  const { user, logout } = useAuth()
  const {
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
  } = useChat()
  const usage = useUsage()
  const [selectedPoolAddress, setSelectedPoolAddress] = useState<string | null>(null)
  const [health, setHealth] = useState<HealthStatus | null>(null)
  const [healthError, setHealthError] = useState<string | null>(null)

  useEffect(() => {
    if (!selectedPoolAddress) return
    if (!summary?.matches.some((match) => match.pool_address === selectedPoolAddress)) {
      setSelectedPoolAddress(null)
    }
  }, [summary, selectedPoolAddress])

  const refreshHealth = useCallback(async () => {
    const controller = new AbortController()
    try {
      const next = await getHealth(controller.signal)
      setHealth(next)
      setHealthError(null)
    } catch (cause) {
      if ((cause as Error)?.name === "AbortError") return
      setHealthError(cause instanceof Error ? cause.message : "Health unavailable")
    }
  }, [])

  useEffect(() => {
    void refreshHealth()
    const id = setInterval(() => {
      if (document.visibilityState === "visible") void refreshHealth()
    }, 45000)
    const onVis = () => {
      if (document.visibilityState === "visible") void refreshHealth()
    }
    document.addEventListener("visibilitychange", onVis)
    return () => {
      clearInterval(id)
      document.removeEventListener("visibilitychange", onVis)
    }
  }, [refreshHealth])

  const selectedMatch =
    summary?.matches.find((match) => match.pool_address === selectedPoolAddress) ?? null

  const selectPool = (poolAddress: string) => {
    setSelectedPoolAddress((current) => (current === poolAddress ? null : poolAddress))
  }

  const buildChatContext = () => {
    const selected = selectedMatch
      ? { pool_address: selectedMatch.pool_address, symbol: selectedMatch.symbol, name: selectedMatch.name, dex: selectedMatch.dex }
      : null
    const matches = (summary?.matches ?? []).slice(0, 8).map((m) => ({
      pool_address: m.pool_address,
      symbol: m.symbol,
      name: m.name,
      dex: m.dex,
    }))
    return { selected, matches }
  }

  const sendWithContext = (message: string) => {
    void send(message, buildChatContext())
  }

  const budget = health?.budget
  const budgetLabel = budget
    ? `calls ${budget.calls_today}/${budget.daily_budget}${budget.exhausted_all ? " · budget exhausted" : budget.exhausted_background ? " · bg budget limited" : ""}`
    : null
  const budgetClass = budget?.exhausted_all ? " budget-exhausted" : budget?.exhausted_background ? " budget-limited" : ""

  return (
    <div className="app">
      <header className="app-header">
        <div>
          <h1>SolanaScope</h1>
          <p className="muted">Describe token behavior. We'll find matching Solana pools.</p>
        </div>
        <div className="header-meta">
          <span className={agentsConfig.useMock ? "mode-badge mock" : "mode-badge"}>
            {agentsConfig.useMock ? "Mock data" : "Live agents"}
          </span>
          <button
            type="button"
            className={`health-pill health-${health?.status ?? (healthError ? "down" : "loading")}${budgetClass}`}
            title={healthError ?? "Refresh health"}
            onClick={() => void refreshHealth()}
          >
            <span className="health-dot" aria-hidden="true" />
            <span>{health ? health.status : healthError ? "health unavailable" : "health…"}</span>
            {health && <span className="muted">{health.universe_size} pools</span>}
            {health?.universe_as_of && <span className="muted">as of {formatDateTime(health.universe_as_of)}</span>}
            {budgetLabel && <span className={budget?.exhausted_all ? "budget-flag bad" : budget?.exhausted_background ? "budget-flag warn" : "muted"}>{budgetLabel}</span>}
          </button>
          <div className="account">
            {usage && (
              <span className="muted" title="Daily free quota, resets every day at 00:00 UTC">
                {usage.messages}/{usage.limits.messages} msgs · resets 00:00 UTC
              </span>
            )}
            <span className="muted" title={user?.id}>{user?.display_name ?? "account"}</span>
            <button type="button" className="link-button small" onClick={() => void logout()}>
              Sign out
            </button>
          </div>
        </div>
      </header>

      <div className="workspace-bar">
        <button type="button" className="link-button small" onClick={newChat} disabled={busy || loadingHistory}>
          + New chat
        </button>
        {!agentsConfig.useMock && (
          <HistoryMenu
            sessions={sessions}
            activeId={chatSessionId}
            onOpen={openChat}
            onDelete={(id) => void deleteChat(id)}
            disabled={busy || loadingHistory}
          />
        )}
      </div>

      <main className="layout">
        <ChatPanel
          messages={messages}
          busy={busy || loadingHistory}
          status={loadingHistory ? "Restoring conversation…" : status}
          error={error}
          onSend={sendWithContext}
        />
        <ResultsPanel
          summary={summary}
          busy={busy || loadingHistory}
          selectedPoolAddress={selectedPoolAddress}
          onSelectPool={selectPool}
        />
      </main>

      {selectedMatch && (
        <PoolInspector match={selectedMatch} onClose={() => setSelectedPoolAddress(null)} />
      )}

      <footer className="app-footer">
        Numbers come from sol-core via CoinGecko. Not financial advice.
      </footer>
    </div>
  )
}
