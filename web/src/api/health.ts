import { agentsConfig } from "./agents"
import type { HealthStatus } from "../types"

export async function getHealth(signal?: AbortSignal): Promise<HealthStatus> {
  if (agentsConfig.useMock) {
    return {
      status: "ok",
      universe_as_of: new Date().toISOString(),
      universe_size: 0,
      budget: {
        calls_today: 0,
        daily_budget: 0,
        reserve_fraction: 0,
        rpm_limit: 0,
        exhausted_background: false,
        exhausted_all: false,
      },
    }
  }

  let response: Response
  try {
    response = await fetch(`${agentsConfig.baseUrl}/api/health`, { signal })
  } catch (cause) {
    if (signal?.aborted) throw cause
    throw new Error("Health unavailable")
  }

  if (!response.ok) {
    throw new Error(`Health unavailable (${response.status})`)
  }

  return (await response.json()) as HealthStatus
}
