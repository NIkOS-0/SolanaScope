import { formatDateTime, formatWarning } from "../format"
import type { SearchSummary } from "../types"
import { MatchCard } from "./MatchCard"

interface ResultsPanelProps {
  summary: SearchSummary | null
  busy: boolean
  selectedPoolAddress: string | null
  onSelectPool: (poolAddress: string) => void
}

export function ResultsPanel({
  summary,
  busy,
  selectedPoolAddress,
  onSelectPool,
}: ResultsPanelProps) {
  if (!summary) {
    return (
      <section className="panel results-panel" aria-busy={busy}>
        <header className="results-head">
          <h2>Matches</h2>
          <span className="muted">{busy ? "searching the universe…" : "waiting for a search"}</span>
        </header>
        <div className="empty-results">
          <p className="muted">
            Matching tokens, the conditions they passed, and their key metrics will appear here.
          </p>
        </div>
      </section>
    )
  }

  const hasSelectable = summary.matches.some((match) => Boolean(match.pool_address))

  return (
    <section className="panel results-panel" aria-busy={busy} aria-live="polite">
      <header className="results-head">
        <h2>
          Matches <span className="count">{summary.count}</span>
        </h2>
        <span className="muted">as of {formatDateTime(summary.as_of)}</span>
      </header>

      {summary.warnings.length > 0 && (
        <ul className="warnings">
          {summary.warnings.map((warning) => (
            <li key={warning}>{formatWarning(warning)}</li>
          ))}
        </ul>
      )}

      {summary.count === 0 ? (
        <div className="empty-results">
          <p className="muted">No tokens matched. Try relaxing one of the conditions.</p>
        </div>
      ) : (
        <>
          {summary.matches.length < summary.count && (
            <p className="showing">
              Showing {summary.matches.length} of {summary.count} matches.
            </p>
          )}
          {hasSelectable && (
            <p className="showing">Select a match to inspect its pool.</p>
          )}
          <div className="match-list">
            {summary.matches.map((match, index) => (
              <MatchCard
                key={`${match.symbol}-${match.dex}-${index}`}
                match={match}
                selected={match.pool_address === selectedPoolAddress}
                onSelect={onSelectPool}
              />
            ))}
          </div>
        </>
      )}

      <details className="details">
        <summary>Run details</summary>
        <div className="details-body">
          <p>Universe as of {formatDateTime(summary.universe_as_of)}</p>
          <p>Sources: {summary.data_sources.length > 0 ? summary.data_sources.join(", ") : "—"}</p>
          {typeof summary.calls_used === "number" && <p>API calls used: {summary.calls_used}</p>}
          {summary.core_version && <p>sol-core: {summary.core_version}</p>}
          {summary.not_evaluated_budget > 0 && (
            <p>Not evaluated due to budget: {summary.not_evaluated_budget}</p>
          )}
          <ul className="stages">
            {summary.stages.map((stage) => (
              <li key={stage.name}>
                <span>{stage.name.replaceAll("_", " ")}</span>
                <strong>{stage.count}</strong>
              </li>
            ))}
          </ul>
          {summary.exclusions_sample && summary.exclusions_sample.length > 0 && (
            <details className="subdetails">
              <summary className="muted">Exclusions (sample {summary.exclusions_sample.length})</summary>
              <ul className="exclusions-list">
                {summary.exclusions_sample.map((ex, i) => (
                  <li key={`${ex.pool_address}-${i}`}>
                    <span className="exclusion-symbol">{ex.symbol || ex.pool_address.slice(0, 8)}</span>
                    <span className="muted">{ex.stage.replaceAll("_", " ")}</span>
                    <span className="exclusion-reason">{ex.reason}</span>
                  </li>
                ))}
              </ul>
            </details>
          )}
          {summary.query !== undefined && (
            <details className="subdetails">
              <summary className="muted">Executed query (DSL)</summary>
              <pre className="query-json">{JSON.stringify(summary.query, null, 2)}</pre>
            </details>
          )}
        </div>
      </details>

      <footer className="attribution">Data: CoinGecko</footer>
    </section>
  )
}
