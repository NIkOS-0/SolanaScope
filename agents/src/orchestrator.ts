import { config } from "./config"

const HEADERS: Record<string, string> = { "X-Service-Token": config.serviceToken }

async function getJson(path: string): Promise<unknown> {
  const res = await fetch(`${config.orchestratorUrl}${path}`, {
    headers: HEADERS,
    signal: AbortSignal.timeout(30_000),
  })
  if (!res.ok) {
    throw new Error(`orchestrator ${path} -> ${res.status}: ${await res.text()}`)
  }
  return res.json()
}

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

export const orchestrator = {
  listMetrics: () => getJson("/api/v1/metrics"),
  listPatterns: () => getJson("/api/v1/patterns"),
  querySchema: () => getJson("/api/v1/query-schema"),
  getPool: (address: string, tf?: string) =>
    getJson(`/api/v1/pools/${encodeURIComponent(address)}${tf ? `?tf=${encodeURIComponent(tf)}` : ""}`),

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
