export type ChatRole = "user" | "assistant"

export interface ChatMessage {
  id: string
  role: ChatRole
  text: string
}

export interface ProgressEvent {
  phase: string
  message: string
}

export interface ConditionSummary {
  path?: string
  metric: string
  params?: Record<string, unknown>
  op: string
  value: number | null
  value2: number | null
  actual: number | null
  status: string
  unit: string
  required: boolean
  weight?: number
  source?: string
  as_of?: string | null
  note?: string | null
}

export interface StructureCheckSummary {
  name: string
  value: number
  threshold: string
  ok: boolean
}

export interface PatternSummary {
  index: number
  similarity: number | null
  status: string
  required?: boolean
  weight?: number
  algorithm?: string
  timeframe?: string
  matched_start_ts?: number | null
  matched_end_ts?: number | null
  note?: string | null
  structure_ok?: boolean | null
  structure?: StructureCheckSummary[]
  query_series?: number[]
  matched_series?: number[]
}

export interface ExclusionSummary {
  pool_address: string
  symbol: string
  stage: string
  reason: string
}

export interface MatchSummary {
  pool_address: string
  symbol: string
  name: string
  dex: string
  status: string
  final_score: number | null
  data_coverage: number
  key_metrics: Record<string, number | null>
  conditions: ConditionSummary[]
  patterns: PatternSummary[]
}

export interface StageSummary {
  name: string
  count: number
}

export interface SearchSummary {
  count: number
  as_of: string
  universe_as_of: string
  data_sources: string[]
  warnings: string[]
  not_evaluated_budget: number
  calls_used?: number
  core_version?: string
  query?: unknown
  stages: StageSummary[]
  exclusions_sample?: ExclusionSummary[]
  matches: MatchSummary[]
}

export type PoolTimeframe = "1m" | "5m" | "15m" | "1h" | "4h" | "1d"
export type PoolWindow = "m5" | "h1" | "h6" | "h24"

export interface PoolOhlcv {
  timeframe: PoolTimeframe
  ts: number[]
  open: number[]
  high: number[]
  low: number[]
  close: number[]
  volume: number[]
}

export interface PoolSnapshot {
  pool_address: string
  base_token_mint: string
  quote_token_mint: string
  symbol: string
  name: string
  dex: string
  price_usd: number | null
  market_cap_usd: number | null
  fdv_usd: number | null
  liquidity_usd: number | null
  volume_usd: Record<PoolWindow, number | null>
  price_change_pct: Record<PoolWindow, number | null>
  buys: Record<PoolWindow, number | null>
  sells: Record<PoolWindow, number | null>
  buyers: Record<PoolWindow, number | null>
  sellers: Record<PoolWindow, number | null>
  pool_created_at: string | null
  as_of: string
  extra: Record<string, number | null>
}

export interface PoolDetailResponse {
  snapshot: PoolSnapshot
  ohlcv: PoolOhlcv | null
}

export interface ChatContextMatch {
  pool_address: string
  symbol: string
  name: string
  dex: string
}

export interface ChatContext {
  selected?: ChatContextMatch | null
  matches?: ChatContextMatch[]
}

export interface ChatHandlers {
  onStatus?: (event: ProgressEvent) => void
  onAnswer?: (text: string) => void
  onResult?: (summary: SearchSummary | null) => void
}

export interface BudgetStatus {
  calls_today: number
  daily_budget: number
  reserve_fraction: number
  rpm_limit: number
  exhausted_background: boolean
  exhausted_all: boolean
}

export interface HealthStatus {
  status: "ok" | "degraded"
  universe_as_of: string | null
  universe_size: number
  budget: BudgetStatus
}

export interface StoredMessage {
  id: string
  role: string
  content: string
  created_at: string
}

export interface ChatSessionMeta {
  id: string
  title: string | null
  created_at: string
  updated_at: string
}

export interface ChatSessionDetail extends ChatSessionMeta {
  latest_summary: SearchSummary | null
}
