import { mockPoolDetail } from "../mocks/mockPools"
import type { PoolDetailResponse, PoolOhlcv, PoolTimeframe } from "../types"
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

export async function getPoolOhlcv(
  address: string,
  timeframe: PoolTimeframe,
  beforeTs: number,
  limit = 300,
  signal?: AbortSignal,
): Promise<PoolOhlcv> {
  const params = new URLSearchParams({ tf: timeframe, before_ts: String(beforeTs), limit: String(limit) })
  return apiFetch<PoolOhlcv>(`/api/pools/${encodeURIComponent(address)}/ohlcv?${params.toString()}`, {
    signal,
  })
}
