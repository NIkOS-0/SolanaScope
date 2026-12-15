const METRIC_LABELS: Record<string, string> = {
  price_usd: "Price",
  market_cap_usd: "Market cap",
  fdv_usd: "FDV",
  liquidity_usd: "Liquidity",
  pool_age_hours: "Pool age",
  volume_usd_h1: "Volume (1h)",
  volume_usd_h6: "Volume (6h)",
  volume_usd_h24: "Volume (24h)",
  buys_h24: "Buys (24h)",
  sells_h24: "Sells (24h)",
  buyers_h24: "Buyers (24h)",
  sellers_h24: "Sellers (24h)",
  holders_count: "Holders",
  top10_holders_pct: "Top 10 holders",
  gt_score: "GT score",
  volume_to_mcap: "Volume / market cap",
  volume_to_liquidity: "Volume / liquidity",
  buy_sell_count_ratio: "Buy / sell count",
  buyer_seller_ratio: "Buyer / seller",
}

const WINDOWS: Record<string, string> = { h1: "1h", h6: "6h", h24: "24h" }
const ACRONYMS = new Set(["usd", "fdv", "tvl", "rsi", "ema", "sma", "macd", "atr", "roc", "bb", "dex", "gt"])

const OPS: Record<string, string> = {
  gt: ">",
  gte: "≥",
  lt: "<",
  lte: "≤",
  between: "between",
  crosses_above: "crosses above",
  crosses_below: "crosses below",
  increasing: "increasing",
  decreasing: "decreasing",
}

const WARNING_LABELS: Record<string, string> = {
  ranking_fallback_liquidity:
    "No similarity score for this query (all conditions were hard filters), so results are sorted by liquidity.",
}

const number = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 })
const precise = new Intl.NumberFormat("en-US", { maximumFractionDigits: 6 })
const integer = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 })
const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 2 })
const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 })
const moneyPrecise = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 6 })

export function formatNumber(value: number): string {
  return value !== 0 && Math.abs(value) < 1 ? precise.format(value) : number.format(value)
}

export function formatInteger(value: number): string {
  return integer.format(value)
}

export function formatMoney(value: number): string {
  const absolute = Math.abs(value)
  if (absolute >= 1_000_000) return `${value < 0 ? "-" : ""}$${compact.format(absolute)}`
  if (absolute >= 1) return money.format(value)
  return moneyPrecise.format(value)
}

export function formatMetricLabel(metric: string): string {
  const known = METRIC_LABELS[metric]
  if (known) return known

  const parts = metric.split("_").filter(Boolean)
  if (parts.length === 0) return metric

  let window = ""
  const windowKey = parts[parts.length - 1]
  if (WINDOWS[windowKey]) {
    window = ` (${WINDOWS[windowKey]})`
    parts.pop()
  }

  let unit = ""
  const unitKey = parts[parts.length - 1]
  if (unitKey === "usd") {
    unit = " USD"
    parts.pop()
  } else if (unitKey === "pct") {
    unit = " %"
    parts.pop()
  } else if (unitKey === "hours") {
    parts.pop()
  }

  const words = parts.map((part) =>
    ACRONYMS.has(part) ? part.toUpperCase() : part.charAt(0).toUpperCase() + part.slice(1),
  )
  return `${words.join(" ")}${window}${unit}`.trim()
}

export function formatMetricValue(metric: string, value: number | null): string {
  if (value === null || Number.isNaN(value)) return "—"
  if (metric.endsWith("_usd") || metric.includes("_usd_")) return formatMoney(value)
  if (metric.endsWith("_pct")) return `${formatNumber(value)}%`
  if (metric.endsWith("_hours")) return `${formatNumber(value)} h`
  if (metric.endsWith("_count") || /^(buys|sells|buyers|sellers)_/.test(metric)) return formatInteger(value)
  return formatNumber(value)
}

export function formatConditionValue(value: number | null, unit: string): string {
  if (value === null || Number.isNaN(value)) return "—"
  if (unit === "usd") return formatMoney(value)
  if (unit === "pct") return `${formatNumber(value)}%`
  if (unit === "hours") return `${formatNumber(value)} h`
  return formatNumber(value)
}

export function formatOp(op: string): string {
  return OPS[op] ?? op
}

export function formatDateTime(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })
}

export function formatRelativeTime(value: string): string {
  const then = new Date(value).getTime()
  if (Number.isNaN(then)) return value
  const minutes = Math.floor((Date.now() - then) / 60000)
  if (minutes < 1) return "just now"
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  if (days < 7) return `${days}d ago`
  return formatDateTime(value)
}

export function formatWarning(warning: string): string {
  const known = WARNING_LABELS[warning]
  if (known) return known
  return warning.replaceAll("_", " ").replace(/^./, (character) => character.toUpperCase())
}
