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
  metric: string
  op: string
  value: number | null
  value2: number | null
  actual: number | null
  status: string
  unit: string
  required: boolean
}

export interface PatternSummary {
  index: number
  similarity: number | null
  status: string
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
  stages: StageSummary[]
  matches: MatchSummary[]
}

export interface ChatHandlers {
  onStatus?: (event: ProgressEvent) => void
  onAnswer?: (text: string) => void
  onResult?: (summary: SearchSummary | null) => void
}
