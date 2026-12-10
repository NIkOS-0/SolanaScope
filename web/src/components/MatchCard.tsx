import type { KeyboardEvent } from "react"

import {
  formatConditionValue,
  formatMetricLabel,
  formatMetricValue,
  formatNumber,
  formatOp,
} from "../format"
import type { MatchSummary } from "../types"

interface MatchCardProps {
  match: MatchSummary
  selected: boolean
  onSelect: (poolAddress: string) => void
}

export function MatchCard({ match, selected, onSelect }: MatchCardProps) {
  const metrics = Object.entries(match.key_metrics)
  const selectable = Boolean(match.pool_address)

  const select = () => {
    if (selectable) onSelect(match.pool_address)
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key !== "Enter" && event.key !== " ") return
    event.preventDefault()
    select()
  }

  return (
    <article
      className={[
        "match-card",
        selectable ? "match-card-selectable" : "",
        selected ? "match-card-selected" : "",
      ]
        .filter(Boolean)
        .join(" ")}
      role={selectable ? "button" : undefined}
      tabIndex={selectable ? 0 : undefined}
      aria-pressed={selectable ? selected : undefined}
      onClick={selectable ? select : undefined}
      onKeyDown={selectable ? handleKeyDown : undefined}
    >
      <header className="match-head">
        <div>
          <h3>{match.symbol}</h3>
          <p className="muted">{match.name}</p>
        </div>
        <div className="badges">
          {selected && <span className="badge badge-selected">Inspecting</span>}
          <span className="badge">{match.dex}</span>
          <span className={match.status === "match" ? "badge badge-match" : "badge"}>
            {match.status}
          </span>
        </div>
      </header>

      <div className="match-meta">
        <span>Coverage {Math.round(match.data_coverage * 100)}%</span>
        {match.final_score !== null && <span>Score {formatNumber(match.final_score)}</span>}
      </div>

      {metrics.length > 0 && (
        <dl className="metrics">
          {metrics.map(([metric, value]) => (
            <div key={metric} className="metric">
              <dt>{formatMetricLabel(metric)}</dt>
              <dd>{formatMetricValue(metric, value)}</dd>
            </div>
          ))}
        </dl>
      )}

      {match.conditions.length > 0 && (
        <ul className="conditions">
          {match.conditions.map((condition, index) => {
            const target =
              condition.op === "between" && condition.value2 !== null
                ? `${formatConditionValue(condition.value, condition.unit)} – ${formatConditionValue(
                    condition.value2,
                    condition.unit,
                  )}`
                : `${formatOp(condition.op)} ${formatConditionValue(condition.value, condition.unit)}`

            return (
              <li
                key={`${condition.metric}-${index}`}
                className={`condition condition-${condition.status}`}
              >
                <span className="condition-dot" aria-hidden="true" />
                <span className="condition-label">{formatMetricLabel(condition.metric)}</span>
                <span className="condition-status">{condition.status}</span>
                <span className="condition-target">{target}</span>
                <span className="condition-actual">
                  {formatConditionValue(condition.actual, condition.unit)}
                </span>
              </li>
            )
          })}
        </ul>
      )}

      {match.patterns.length > 0 && (
        <ul className="patterns">
          {match.patterns.map((pattern) => (
            <li key={pattern.index}>
              Pattern #{pattern.index} · similarity{" "}
              {pattern.similarity === null ? "—" : formatNumber(pattern.similarity)} · {pattern.status}
            </li>
          ))}
        </ul>
      )}
    </article>
  )
}
