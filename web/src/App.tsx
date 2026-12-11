import { useEffect, useState } from "react"

import { agentsConfig } from "./api/agents"
import { getHealth } from "./api/health"
import { ChatPanel } from "./components/ChatPanel"
import { PoolInspector } from "./components/PoolInspector"
import { ResultsPanel } from "./components/ResultsPanel"
import { formatDateTime } from "./format"
import { useChat } from "./hooks/useChat"
import type { HealthStatus } from "./types"

export function App() {
  const { messages, summary, status, error, busy, send } = useChat()
  const [selectedPoolAddress, setSelectedPoolAddress] = useState<string | null>(null)
  const [health, setHealth] = useState<HealthStatus | null>(null)
  const [healthError, setHealthError] = useState<string | null>(null)

  useEffect(() => {
    if (!selectedPoolAddress) return
    if (!summary?.matches.some((match) => match.pool_address === selectedPoolAddress)) {
      setSelectedPoolAddress(null)
    }
  }, [summary, selectedPoolAddress])

  useEffect(() => {
    let active = true
    const load = async () => {
      const controller = new AbortController()
      try {
        const next = await getHealth(controller.signal)
        if (!active) return
        setHealth(next)
        setHealthError(null)
      } catch (cause) {
        if (!active) return
        setHealthError(cause instanceof Error ? cause.message : "Health unavailable")
      }
    }
    void load()
    const id = setInterval(load, 45000)
    return () => {
      active = false
      clearInterval(id)
    }
  }, [])

  const selectedMatch =
    summary?.matches.find((match) => match.pool_address === selectedPoolAddress) ?? null

  const selectPool = (poolAddress: string) => {
    setSelectedPoolAddress((current) => (current === poolAddress ? null : poolAddress))
  }

  const budget = health?.budget
  const budgetLabel = budget
    ? `calls ${budget.calls_today}/${budget.daily_budget}${budget.exhausted_all ? " · exhausted" : budget.exhausted_background ? " · bg limited" : ""}`
    : null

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
          <div className={`health-pill health-${health?.status ?? (healthError ? "down" : "loading")}`} title={healthError ?? undefined}>
            <span className="health-dot" aria-hidden="true" />
            <span>{health ? health.status : healthError ? "health unavailable" : "health…"}</span>
            {health && <span className="muted">{health.universe_size} pools</span>}
            {health?.universe_as_of && <span className="muted">as of {formatDateTime(health.universe_as_of)}</span>}
            {budgetLabel && <span className="muted">{budgetLabel}</span>}
          </div>
        </div>
      </header>

      <main className="layout">
        <ChatPanel messages={messages} busy={busy} status={status} error={error} onSend={send} />
        <ResultsPanel
          summary={summary}
          busy={busy}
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
