import { mockPoolDetail } from "../mocks/mockPools"
import type { PoolDetailResponse, PoolTimeframe } from "../types"
import { agentsConfig } from "./agents"

export async function getPoolDetail(
  address: string,
  timeframe: PoolTimeframe = "1h",
  signal?: AbortSignal,
): Promise<PoolDetailResponse> {
  if (agentsConfig.useMock) {
    return mockPoolDetail(address, timeframe)
  }

  let response: Response
  try {
    response = await fetch(
      `${agentsConfig.baseUrl}/api/pools/${encodeURIComponent(address)}?tf=${encodeURIComponent(timeframe)}`,
      { signal },
    )
  } catch (cause) {
    if (signal?.aborted) throw cause
    throw new Error(`Cannot reach the agents server at ${agentsConfig.baseUrl}. Is it running?`)
  }

  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as { message?: string; error?: string } | null
    throw new Error(
      payload?.message ?? payload?.error ?? `Pool request failed with status ${response.status}`,
    )
  }

  return (await response.json()) as PoolDetailResponse
}
