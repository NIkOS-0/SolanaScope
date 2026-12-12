import { useEffect, useRef, useState } from "react"

import { getPoolDetail } from "../api/pools"
import { formatDateTime, formatInteger, formatMetricValue, formatNumber } from "../format"
import type { MatchSummary, PoolDetailResponse, PoolTimeframe } from "../types"
import { PriceChart } from "./PriceChart"

const TIMEFRAMES: PoolTimeframe[] = ["1m", "5m", "15m", "1h", "4h", "1d"]

interface PoolInspectorProps {
  match: MatchSummary
  onClose: () => void
}

export function PoolInspector({ match, onClose }: PoolInspectorProps) {
  const sectionRef = useRef<HTMLElement>(null)
  const [timeframe, setTimeframe] = useState<PoolTimeframe>("1h")
  const [detail, setDetail] = useState<PoolDetailResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setError(null)
    setDetail(null)

    getPoolDetail(match.pool_address, timeframe, controller.signal)
      .then((response) => {
        if (controller.signal.aborted) return
        setDetail(response)
        setLoading(false)
      })
      .catch((cause) => {
        if (controller.signal.aborted) return
        setError(cause instanceof Error ? cause.message : "Unable to load pool data.")
        setLoading(false)
      })

    return () => controller.abort()
  }, [match.pool_address, timeframe, attempt])

  useEffect(() => {
    sectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })
  }, [match.pool_address])

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose()
    }
    document.addEventListener("keydown", handleKeyDown)
    return () => document.removeEventListener("keydown", handleKeyDown)
  }, [onClose])

  const snapshot = detail?.snapshot
  const title = snapshot?.symbol ?? match.symbol
  const name = snapshot?.name ?? match.name

  return (
    <section
      ref={sectionRef}
      className="panel pool-inspector"
      aria-busy={loading}
      aria-live="polite"
    >
      <header className="inspector-head">
        <div>
          <p className="inspector-eyebrow">Pool inspector</p>
          <h2>
            {title} <span className="muted">{name}</span>
          </h2>
          <p className="muted inspector-address">
            {snapshot?.dex ?? match.dex} · {match.pool_address}
          </p>
        </div>
        <button
          type="button"
          className="inspector-close"
          onClick={onClose}
          aria-label="Close pool inspector"
          title="Close (Esc)"
        >
          Close
        </button>
      </header>

      {loading && (
        <div className="inspector-state">
          <span className="spinner" aria-hidden="true" />
          <span className="muted">Loading pool data…</span>
        </div>
      )}

      {!loading && error && (
        <div className="inspector-state inspector-error">
          <p>{error}</p>
          <button type="button" className="inspector-retry" onClick={() => setAttempt((value) => value + 1)}>
            Retry
          </button>
        </div>
      )}

      {!loading && !error && detail && snapshot && (
        <>
          <div className="inspector-grid">
            <dl className="inspector-metrics">
              <InspectorMetric label="Price" value={formatMetricValue("price_usd", snapshot.price_usd)} />
              <InspectorMetric
                label="Liquidity"
                value={formatMetricValue("liquidity_usd", snapshot.liquidity_usd)}
              />
              <InspectorMetric
                label="Market cap"
                value={formatMetricValue("market_cap_usd", snapshot.market_cap_usd)}
              />
              <InspectorMetric label="FDV" value={formatMetricValue("fdv_usd", snapshot.fdv_usd)} />
              <InspectorMetric
                label="Volume 24h"
                value={formatMetricValue("volume_usd_h24", snapshot.volume_usd.h24)}
              />
              <InspectorMetric
                label="Change 24h"
                value={
                  snapshot.price_change_pct.h24 === null
                    ? "—"
                    : `${formatNumber(snapshot.price_change_pct.h24)}%`
                }
              />
              <InspectorMetric
                label="Buys 24h"
                value={snapshot.buys.h24 === null ? "—" : formatInteger(snapshot.buys.h24)}
              />
              <InspectorMetric
                label="Sells 24h"
                value={snapshot.sells.h24 === null ? "—" : formatInteger(snapshot.sells.h24)}
              />
            </dl>

            <aside className="inspector-aside">
              <dl className="inspector-facts">
                <div>
                  <dt>Pool created</dt>
                  <dd>{snapshot.pool_created_at ? formatDateTime(snapshot.pool_created_at) : "—"}</dd>
                </div>
                <div>
                  <dt>Snapshot</dt>
                  <dd>{formatDateTime(snapshot.as_of)}</dd>
                </div>
                <div>
                  <dt>Base mint</dt>
                  <dd title={snapshot.base_token_mint}>{shortAddress(snapshot.base_token_mint)}</dd>
                </div>
                <div>
                  <dt>Quote mint</dt>
                  <dd title={snapshot.quote_token_mint}>{shortAddress(snapshot.quote_token_mint)}</dd>
                </div>
              </dl>

              <div className="inspector-links">
                <a href={`https://solscan.io/account/${snapshot.pool_address}`} target="_blank" rel="noreferrer">
                  Solscan ↗
                </a>
                <a
                  href={`https://dexscreener.com/solana/${snapshot.pool_address}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  DexScreener ↗
                </a>
              </div>
            </aside>
          </div>

          <div className="inspector-chart">
            <div className="inspector-chart-head">
              <div className="inspector-chart-title">
                <h3>Price · {detail.ohlcv?.timeframe ?? timeframe}</h3>
                <div className="timeframe-tabs" aria-label="Chart timeframe">
                  {TIMEFRAMES.map((tf) => (
                    <button
                      key={tf}
                      type="button"
                      className={tf === timeframe ? "tf-tab tf-tab-active" : "tf-tab"}
                      onClick={() => setTimeframe(tf)}
                      disabled={loading && tf === timeframe}
                    >
                      {tf}
                    </button>
                  ))}
                </div>
              </div>
              <span className="muted">
                {detail.ohlcv ? `${detail.ohlcv.ts.length} candles loaded` : `No OHLCV for ${timeframe}`}
              </span>
            </div>
            {detail.ohlcv ? (
              <PriceChart ohlcv={detail.ohlcv} />
            ) : (
              <div className="inspector-chart-placeholder">
                <span className="muted">No OHLCV series was returned for this pool ({timeframe}).</span>
              </div>
            )}
          </div>

          <footer className="attribution">Data: CoinGecko · Not financial advice.</footer>
        </>
      )}
    </section>
  )
}

function InspectorMetric({ label, value }: { label: string; value: string }) {
  return (
    <div className="inspector-metric">
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  )
}

function shortAddress(address: string): string {
  return address.length > 12 ? `${address.slice(0, 6)}…${address.slice(-6)}` : address
}
