import type { Tool } from "@mozaik-ai/core"

import { orchestrator } from "./orchestrator"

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

export interface SearchSummary {
  count: number
  as_of: string
  universe_as_of: string
  data_sources: string[]
  warnings: string[]
  not_evaluated_budget: number
  stages: Array<{ name: string; count: number }>
  matches: MatchSummary[]
}

let lastSearch: SearchSummary | null = null

export function getLastSearchSummary(): SearchSummary | null {
  return lastSearch
}

export function resetLastSearchSummary(): void {
  lastSearch = null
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

function metricRecord(value: unknown): Record<string, number | null> {
  const record = asRecord(value)
  if (!record) return {}
  const metrics: Record<string, number | null> = {}
  for (const [key, entry] of Object.entries(record)) {
    if (typeof entry === "number" || entry === null) metrics[key] = entry
  }
  return metrics
}

export function rememberAgentSearchSummary(text: string): void {
  if (lastSearch) return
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
      final_score: typeof match.final_score === "number" ? match.final_score : null,
      data_coverage: typeof match.data_coverage === "number" ? match.data_coverage : 0,
      key_metrics: metricRecord(match.key_metrics),
      conditions: Array.isArray(match.conditions)
        ? match.conditions.map((rawCondition) => {
            const condition = asRecord(rawCondition) ?? {}
            return {
              metric: String(condition.metric ?? ""),
              op: String(condition.op ?? ""),
              value: typeof condition.value === "number" ? condition.value : null,
              value2: typeof condition.value2 === "number" ? condition.value2 : null,
              actual: typeof condition.actual === "number" ? condition.actual : null,
              status: String(condition.status ?? "unknown"),
              unit: String(condition.unit ?? ""),
              required: typeof condition.required === "boolean" ? condition.required : true,
            }
          })
        : [],
      patterns: Array.isArray(match.patterns)
        ? match.patterns.map((rawPattern) => {
            const pattern = asRecord(rawPattern) ?? {}
            return {
              index: typeof pattern.index === "number" ? pattern.index : 0,
              similarity: typeof pattern.similarity === "number" ? pattern.similarity : null,
              status: String(pattern.status ?? "unknown"),
            }
          })
        : [],
    }
  })

  lastSearch = {
    count: typeof payload.count === "number" ? payload.count : matches.length,
    as_of: typeof payload.as_of === "string" ? payload.as_of : new Date().toISOString(),
    universe_as_of:
      typeof payload.universe_as_of === "string" ? payload.universe_as_of : new Date().toISOString(),
    data_sources: stringArray(payload.data_sources),
    warnings: stringArray(payload.warnings),
    not_evaluated_budget:
      typeof payload.not_evaluated_budget === "number" ? payload.not_evaluated_budget : 0,
    stages: [],
    matches,
  }
}

function summarize(result: any): SearchSummary {
  const matches: MatchSummary[] = (result.matches ?? []).slice(0, 8).map((m: any) => ({
    pool_address: String(m.pool_address ?? ""),
    symbol: m.symbol,
    name: m.name,
    dex: m.dex,
    status: m.status,
    final_score: m.final_score ?? null,
    data_coverage: m.data_coverage,
    key_metrics: m.key_metrics ?? {},
    conditions: (m.conditions ?? []).map((c: any) => ({
      metric: c.metric,
      op: c.op,
      value: c.value ?? null,
      value2: c.value2 ?? null,
      actual: c.actual ?? null,
      status: c.status,
      unit: c.unit,
      required: c.required,
    })),
    patterns: (m.patterns ?? []).map((p: any) => ({
      index: p.index,
      similarity: p.similarity ?? null,
      status: p.status,
    })),
  }))

  return {
    count: result.matches?.length ?? 0,
    as_of: result.as_of,
    universe_as_of: result.universe_as_of,
    data_sources: result.data_sources ?? [],
    warnings: result.warnings ?? [],
    not_evaluated_budget: result.not_evaluated_budget ?? 0,
    stages: (result.stages ?? []).map((s: any) => ({ name: s.name, count: s.count })),
    matches,
  }
}

export const dataTools: Tool[] = [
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
        lastSearch = summary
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
