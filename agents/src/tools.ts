import type { Tool } from "@mozaik-ai/core"

import type { OrchestratorClient } from "./orchestrator"

export interface ConditionSummary {
  path: string
  metric: string
  params: Record<string, unknown>
  op: string
  value: number | null
  value2: number | null
  actual: number | null
  status: string
  unit: string
  required: boolean
  weight: number
  source: string
  as_of: string | null
  note: string | null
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
  required: boolean
  weight: number
  algorithm: string
  timeframe: string
  matched_start_ts: number | null
  matched_end_ts: number | null
  note: string | null
  structure_ok: boolean | null
  structure: StructureCheckSummary[]
  query_series: number[]
  matched_series: number[]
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
  stages: Array<{ name: string; count: number }>
  exclusions_sample: ExclusionSummary[]
  matches: MatchSummary[]
}

/**
 * Per-turn mutable state. One instance per chat request so concurrent users
 * never share the last search or the "search ran" flag.
 */
export class TurnState {
  lastSearch: SearchSummary | null = null
  searchRanThisTurn = false

  begin(): void {
    this.searchRanThisTurn = false
  }

  getLastSearch(): SearchSummary | null {
    return this.lastSearch
  }

  didSearchRun(): boolean {
    return this.searchRanThisTurn
  }

  rememberAgentSearchSummary(text: string): void {
    if (this.lastSearch) return
    const payload = parseAgentSummary(text)
    if (!payload || payload.error || !Array.isArray(payload.matches)) return

    const matches: MatchSummary[] = payload.matches.map((raw) => {
      const match = asRecord(raw) ?? {}
      return {
        pool_address: String(match.pool_address ?? ""),
        symbol: String(match.symbol ?? ""),
        name: String(match.name ?? ""),
        dex: String(match.dex ?? ""),
        status: String(match.status ?? "unknown"),
        final_score: numberOrNull(match.final_score),
        data_coverage: typeof match.data_coverage === "number" ? match.data_coverage : 0,
        key_metrics: metricRecord(match.key_metrics),
        conditions: Array.isArray(match.conditions)
          ? match.conditions.map((rawCondition) => summarizeCondition(asRecord(rawCondition) ?? {}))
          : [],
        patterns: Array.isArray(match.patterns)
          ? match.patterns.map((rawPattern) => summarizePattern(asRecord(rawPattern) ?? {}))
          : [],
      }
    })

    this.lastSearch = {
      count: typeof payload.count === "number" ? payload.count : matches.length,
      as_of: typeof payload.as_of === "string" ? payload.as_of : new Date().toISOString(),
      universe_as_of:
        typeof payload.universe_as_of === "string" ? payload.universe_as_of : new Date().toISOString(),
      data_sources: stringArray(payload.data_sources),
      warnings: stringArray(payload.warnings),
      not_evaluated_budget:
        typeof payload.not_evaluated_budget === "number" ? payload.not_evaluated_budget : 0,
      calls_used: typeof payload.calls_used === "number" ? payload.calls_used : undefined,
      core_version: typeof payload.core_version === "string" ? payload.core_version : undefined,
      query: payload.query,
      stages: Array.isArray(payload.stages)
        ? payload.stages.map((s) => {
            const stage = asRecord(s) ?? {}
            return { name: String(stage.name ?? ""), count: typeof stage.count === "number" ? stage.count : 0 }
          })
        : [],
      exclusions_sample: Array.isArray(payload.exclusions_sample)
        ? payload.exclusions_sample.slice(0, 20).map((e) => {
            const ex = asRecord(e) ?? {}
            return {
              pool_address: String(ex.pool_address ?? ""),
              symbol: String(ex.symbol ?? ""),
              stage: String(ex.stage ?? ""),
              reason: String(ex.reason ?? ""),
            }
          })
        : [],
      matches,
    }
  }
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null
}

function parseAgentSummary(text: string): Record<string, unknown> | null {
  const trimmed = text.trim()
  const candidates = [trimmed]
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i)
  if (fenced) candidates.push(fenced[1].trim())
  const start = trimmed.indexOf("{")
  const end = trimmed.lastIndexOf("}")
  if (start !== -1 && end > start) candidates.push(trimmed.slice(start, end + 1))

  for (const candidate of candidates) {
    try {
      const record = asRecord(JSON.parse(candidate))
      if (record) return record
    } catch {
      continue
    }
  }
  return null
}

function stringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : []
}

function numberArray(value: unknown): number[] {
  return Array.isArray(value) ? value.filter((item): item is number => typeof item === "number") : []
}

function numberOrNull(value: unknown): number | null {
  return typeof value === "number" ? value : null
}

function stringOrNull(value: unknown): string | null {
  return typeof value === "string" ? value : null
}

function metricRecord(value: unknown): Record<string, number | null> {
  const record = asRecord(value)
  if (!record) return {}
  const metrics: Record<string, number | null> = {}
  for (const [key, entry] of Object.entries(record)) {
    if (typeof entry === "number" || entry === null) metrics[key] = entry
  }
  return metrics
}

function summarizeCondition(c: any): ConditionSummary {
  return {
    path: String(c.path ?? ""),
    metric: String(c.metric ?? ""),
    params: asRecord(c.params) ?? {},
    op: String(c.op ?? ""),
    value: numberOrNull(c.value),
    value2: numberOrNull(c.value2),
    actual: numberOrNull(c.actual),
    status: String(c.status ?? "unknown"),
    unit: String(c.unit ?? ""),
    required: typeof c.required === "boolean" ? c.required : true,
    weight: typeof c.weight === "number" ? c.weight : 1,
    source: String(c.source ?? ""),
    as_of: stringOrNull(c.as_of),
    note: stringOrNull(c.note),
  }
}

function summarizePattern(p: any): PatternSummary {
  const structure = Array.isArray(p.structure)
    ? p.structure.map((s: any) => {
        const check = asRecord(s) ?? {}
        return {
          name: String(check.name ?? ""),
          value: typeof check.value === "number" ? check.value : 0,
          threshold: String(check.threshold ?? ""),
          ok: Boolean(check.ok),
        }
      })
    : []
  return {
    index: typeof p.index === "number" ? p.index : 0,
    similarity: numberOrNull(p.similarity),
    status: String(p.status ?? "unknown"),
    required: typeof p.required === "boolean" ? p.required : true,
    weight: typeof p.weight === "number" ? p.weight : 1,
    algorithm: String(p.algorithm ?? ""),
    timeframe: String(p.timeframe ?? ""),
    matched_start_ts: numberOrNull(p.matched_start_ts),
    matched_end_ts: numberOrNull(p.matched_end_ts),
    note: stringOrNull(p.note),
    structure_ok: typeof p.structure_ok === "boolean" ? p.structure_ok : null,
    structure,
    query_series: numberArray(p.query_series),
    matched_series: numberArray(p.matched_series),
  }
}

function summarize(result: any): SearchSummary {
  const matches: MatchSummary[] = (result.matches ?? []).slice(0, 8).map((m: any) => ({
    pool_address: String(m.pool_address ?? ""),
    symbol: String(m.symbol ?? ""),
    name: String(m.name ?? ""),
    dex: String(m.dex ?? ""),
    status: String(m.status ?? "unknown"),
    final_score: numberOrNull(m.final_score),
    data_coverage: typeof m.data_coverage === "number" ? m.data_coverage : 0,
    key_metrics: metricRecord(m.key_metrics),
    conditions: Array.isArray(m.conditions) ? m.conditions.map(summarizeCondition) : [],
    patterns: Array.isArray(m.patterns) ? m.patterns.map(summarizePattern) : [],
  }))

  return {
    count: Array.isArray(result.matches) ? result.matches.length : 0,
    as_of: String(result.as_of ?? ""),
    universe_as_of: String(result.universe_as_of ?? ""),
    data_sources: stringArray(result.data_sources),
    warnings: stringArray(result.warnings),
    not_evaluated_budget: typeof result.not_evaluated_budget === "number" ? result.not_evaluated_budget : 0,
    calls_used: typeof result.calls_used === "number" ? result.calls_used : undefined,
    core_version: typeof result.core_version === "string" ? result.core_version : undefined,
    query: result.query,
    stages: Array.isArray(result.stages)
      ? result.stages.map((s: any) => ({
          name: String(asRecord(s)?.name ?? ""),
          count: typeof asRecord(s)?.count === "number" ? (asRecord(s)?.count as number) : 0,
        }))
      : [],
    exclusions_sample: Array.isArray(result.exclusions_sample)
      ? result.exclusions_sample.slice(0, 20).map((e: any) => {
          const ex = asRecord(e) ?? {}
          return {
            pool_address: String(ex.pool_address ?? ""),
            symbol: String(ex.symbol ?? ""),
            stage: String(ex.stage ?? ""),
            reason: String(ex.reason ?? ""),
          }
        })
      : [],
    matches,
  }
}

export function createDataTools(orchestrator: OrchestratorClient, turn: TurnState): Tool[] {
  return [
    {
      type: "function",
      name: "get_query_schema",
      description: "Return the JSON Schema of the sol-core Query DSL. Call this if you are unsure how to build a valid Query.",
      strict: false,
      parameters: { type: "object", properties: {}, additionalProperties: false },
      invoke: async () => orchestrator.querySchema(),
    },
    {
      type: "function",
      name: "list_metrics",
      description: "Return the metric catalog: valid metric ids, units, params and availability. Use it to pick metric ids and params.",
      strict: false,
      parameters: { type: "object", properties: {}, additionalProperties: false },
      invoke: async () => orchestrator.listMetrics(),
    },
    {
      type: "function",
      name: "list_patterns",
      description: "Return the chart-pattern library: pattern ids you can reference from a Query.",
      strict: false,
      parameters: { type: "object", properties: {}, additionalProperties: false },
      invoke: async () => orchestrator.listPatterns(),
    },
    {
      type: "function",
      name: "execute_search",
      description:
        "Run a sol-core Query and return matching Solana tokens. Pass a valid Query DSL object as `query`. " +
        "On a validation or data error it returns { error, status, detail } so you can fix the Query and retry.",
      strict: false,
      parameters: {
        type: "object",
        properties: {
          query: {
            type: "object",
            description: "A valid sol-core Query DSL object (version 1.0, network solana).",
            additionalProperties: true,
          },
        },
        required: ["query"],
        additionalProperties: false,
      },
      invoke: async (args: { query: unknown }) => {
        const res = await orchestrator.executeSearch(args.query)
        if (res.ok) {
          const summary = summarize(res.data)
          turn.lastSearch = summary
          turn.searchRanThisTurn = true
          return summary
        }
        return { error: "search_failed", status: res.status, detail: res.detail }
      },
    },
    {
      type: "function",
      name: "get_pool",
      description: "Return one pool's snapshot and optional OHLCV by pool address. Optional timeframe: 1m, 5m, 15m, 1h, 4h, 1d.",
      strict: false,
      parameters: {
        type: "object",
        properties: {
          address: { type: "string", description: "The Solana pool address." },
          tf: { type: "string", description: "Optional OHLCV timeframe." },
        },
        required: ["address"],
        additionalProperties: false,
      },
      invoke: async (args: { address: string; tf?: string }) => orchestrator.getPool(args.address, args.tf),
    },
  ]
}
