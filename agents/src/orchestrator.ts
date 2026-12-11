import { config } from "./config"

const HEADERS: Record<string, string> = { "X-Service-Token": config.serviceToken }

export interface ExecuteOk {
  ok: true
  data: any
}

export interface ExecuteErr {
  ok: false
  status: number
  detail: unknown
}

export type ExecuteResult = ExecuteOk | ExecuteErr

async function requestJson(path: string): Promise<ExecuteResult> {
  const res = await fetch(`${config.orchestratorUrl}${path}`, {
    headers: HEADERS,
    signal: AbortSignal.timeout(30_000),
  })
  if (res.ok) {
    return { ok: true, data: await res.json() }
  }
  let detail: unknown
  try {
    detail = await res.json()
  } catch {
    detail = await res.text()
  }
  return { ok: false, status: res.status, detail }
}

async function getJson(path: string): Promise<unknown> {
  const result = await requestJson(path)
  if (!result.ok) {
    throw new Error(`orchestrator ${path} -> ${result.status}: ${JSON.stringify(result.detail)}`)
  }
  return result.data
}

export const orchestrator = {
  listMetrics: () => getJson("/api/v1/metrics"),
  listPatterns: () => getJson("/api/v1/patterns"),
  querySchema: () => getJson("/api/v1/query-schema"),
  getHealth: () => requestJson("/api/v1/health"),
  getPool: (address: string, tf?: string) =>
    getJson(`/api/v1/pools/${encodeURIComponent(address)}${tf ? `?tf=${encodeURIComponent(tf)}` : ""}`),
  getPoolResult: (address: string, tf?: string) =>
    requestJson(`/api/v1/pools/${encodeURIComponent(address)}${tf ? `?tf=${encodeURIComponent(tf)}` : ""}`),

  async executeSearch(query: unknown): Promise<ExecuteResult> {
    const res = await fetch(`${config.orchestratorUrl}/api/v1/search/execute`, {
      method: "POST",
      headers: { ...HEADERS, "Content-Type": "application/json" },
      body: JSON.stringify({ query }),
      signal: AbortSignal.timeout(60_000),
    })
    if (res.ok) {
      return { ok: true, data: await res.json() }
    }
    let detail: unknown
    try {
      detail = await res.json()
    } catch {
      detail = await res.text()
    }
    return { ok: false, status: res.status, detail }
  },
}
