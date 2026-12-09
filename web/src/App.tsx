import { agentsConfig } from "./api/agents"
import { ChatPanel } from "./components/ChatPanel"
import { ResultsPanel } from "./components/ResultsPanel"
import { useChat } from "./hooks/useChat"

export function App() {
  const { messages, summary, status, error, busy, send } = useChat()

  return (
    <div className="app">
      <header className="app-header">
        <div>
          <h1>SolanaScope</h1>
          <p className="muted">Describe token behavior. We'll find matching Solana pools.</p>
        </div>
        <span className={agentsConfig.useMock ? "mode-badge mock" : "mode-badge"}>
          {agentsConfig.useMock ? "Mock data" : "Live agents"}
        </span>
      </header>

      <main className="layout">
        <ChatPanel messages={messages} busy={busy} status={status} error={error} onSend={send} />
        <ResultsPanel summary={summary} busy={busy} />
      </main>

      <footer className="app-footer">
        Numbers come from sol-core via CoinGecko. Not financial advice.
      </footer>
    </div>
  )
}
