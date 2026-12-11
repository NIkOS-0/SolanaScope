import type { KeyboardEvent } from "react"

import {
  formatConditionValue,
  formatDateTime,
  formatMetricLabel,
  formatMetricValue,
  formatNumber,
  formatOp,
} from "../format"
import type { ConditionSummary, MatchSummary, PatternSummary } from "../types"

interface MatchCardProps {
  match: MatchSummary
  selected: boolean
  onSelect: (poolAddress: string) => void
}

function formatParams(params?: Record<string, unknown>): string | null {
  if (!params) return null
  const entries = Object.entries(params).filter(([, value]) => value !== null && value !== undefined && value !== "")
  if (entries.length === 0) return null
  return entries.map(([key, value]) => `${key}=${String(value)}`).join(" ")
}

function conditionMeta(condition: ConditionSummary): string | null {
  const bits = [
    formatParams(condition.params),
    condition.source ? `src ${condition.source}` : null,
    condition.as_of ? `as of ${formatDateTime(condition.as_of)}` : null,
    condition.note ? condition.note : null,
    !condition.required ? "soft" : null,
  ].filter(Boolean)
  return bits.length > 0 ? bits.join(" · ") : null
}

function patternMeta(pattern: PatternSummary): string {
  const bits = [
    pattern.timeframe ? `tf ${pattern.timeframe}` : null,
    pattern.algorithm ? pattern.algorithm : null,
    pattern.matched_start_ts && pattern.matched_end_ts
      ? `${formatDateTime(new Date(pattern.matched_start_ts * 1000).toISOString())} → ${formatDateTime(new Date(pattern.matched_end_ts * 1000).toISOString())}`
      : null,
    pattern.required === false ? "soft" : null,
  ].filter(Boolean)
  return bits.join(" · ")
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
            const meta = conditionMeta(condition)

            return (
              <li
                key={`${condition.path ?? condition.metric}-${index}`}
                className={`condition condition-${condition.status}`}
                title={condition.path ?? undefined}
              >
                <span className="condition-dot" aria-hidden="true" />
                <div className="condition-main">
                  <span className="condition-label">{formatMetricLabel(condition.metric)}</span>
                  {meta && <span className="condition-meta">{meta}</span>}
                </div>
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
        <div className="patterns-block">
          {match.patterns.map((pattern) => {
            const meta = patternMeta(pattern)
            return (
              <details key={pattern.index} className="pattern-item">
                <summary className="pattern-summary">
                  <span>Pattern #{pattern.index}</span>
                  <span className={`pattern-status pattern-status-${pattern.status}`}>{pattern.status}</span>
                  <span className="muted">
                    sim {pattern.similarity === null ? "—" : formatNumber(pattern.similarity)}
                  </span>
                  {meta && <span className="muted">{meta}</span>}
                </summary>
                <div className="pattern-detail">
                  {pattern.structure_ok !== null && pattern.structure_ok !== undefined && (
                    <p className="muted">Structure: {pattern.structure_ok ? "ok" : "failed"}</p>
                  )}
                  {pattern.note && <p className="pattern-note">{pattern.note}</p>}
                  {pattern.structure && pattern.structure.length > 0 && (
                    <ul className="structure-list">
                      {pattern.structure.map((check, i) => (
                        <li key={`${check.name}-${i}`} className={check.ok ? "structure-ok" : "structure-fail"}>
                          <span>{check.name}</span>
                          <span className="muted">
                            {formatNumber(check.value)} {check.threshold}
                          </span>
                          <span>{check.ok ? "ok" : "fail"}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </details>
            )
          })}
        </div>
      )}
    </article>
  )
}
