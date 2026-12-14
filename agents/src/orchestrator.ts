import { config } from "./config"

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

export class OrchestratorClient {
  private readonly headers: Record<string, string> = { "X-Service-Token": config.serviceToken }

  async requestJson(path: string): Promise<ExecuteResult> {
    const res = await fetch(`${config.orchestratorUrl}${path}`, {
      headers: this.headers,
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

  private async getJson(path: string): Promise<unknown> {
    const result = await this.requestJson(path)
    if (!result.ok) {
      throw new Error(`orchestrator ${path} -> ${result.status}: ${JSON.stringify(result.detail)}`)
    }
    return result.data
  }

  listMetrics = () => this.getJson("/api/v1/metrics")
  listPatterns = () => this.getJson("/api/v1/patterns")
  querySchema = () => this.getJson("/api/v1/query-schema")
  getHealth = () => this.requestJson("/api/v1/health")
  getPool = (address: string, tf?: string) =>
    this.getJson(`/api/v1/pools/${encodeURIComponent(address)}${tf ? `?tf=${encodeURIComponent(tf)}` : ""}`)
  getPoolResult = (address: string, tf?: string) =>
    this.requestJson(`/api/v1/pools/${encodeURIComponent(address)}${tf ? `?tf=${encodeURIComponent(tf)}` : ""}`)

  async executeSearch(query: unknown): Promise<ExecuteResult> {
    const res = await fetch(`${config.orchestratorUrl}/api/v1/search/execute`, {
      method: "POST",
      headers: { ...this.headers, "Content-Type": "application/json" },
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
  }
}

export function createOrchestrator(): OrchestratorClient {
  return new OrchestratorClient()
}
