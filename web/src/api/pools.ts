import { mockPoolDetail } from "../mocks/mockPools"
import type { PoolDetailResponse, PoolTimeframe } from "../types"
import { agentsConfig } from "./agents"
import { apiFetch } from "./client"

export async function getPoolDetail(
  address: string,
  timeframe: PoolTimeframe = "1h",
  signal?: AbortSignal,
): Promise<PoolDetailResponse> {
  if (agentsConfig.useMock) {
    return mockPoolDetail(address, timeframe)
  }

  // Pool details are proxied by the backend; agents is never called from the browser.
  return apiFetch<PoolDetailResponse>(
    `/api/pools/${encodeURIComponent(address)}?tf=${encodeURIComponent(timeframe)}`,
    { signal },
  )
}
