import { agentsConfig } from "./agents"
import { apiFetch } from "./client"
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

  // Health is proxied by the backend; agents is never called from the browser.
  return apiFetch<HealthStatus>("/api/health", { signal })
}
