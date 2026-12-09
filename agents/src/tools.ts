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

function summarize(result: any): SearchSummary {
  const matches: MatchSummary[] = (result.matches ?? []).slice(0, 8).map((m: any) => ({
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
