import type { PoolOhlcv } from "../types"

/**
 * Merge an older OHLCV page into the current one.
 * Overlapping timestamps are de-duplicated and the result is sorted ascending.
 */
export function mergeOhlcv(older: PoolOhlcv, current: PoolOhlcv): PoolOhlcv {
  const byTs = new Map<number, number>()
  for (let i = 0; i < current.ts.length; i += 1) byTs.set(current.ts[i], i)
  for (let i = 0; i < older.ts.length; i += 1) {
    if (!byTs.has(older.ts[i])) byTs.set(older.ts[i], -1 - i)
  }

  const merged: PoolOhlcv = {
    timeframe: current.timeframe,
    ts: [],
    open: [],
    high: [],
    low: [],
    close: [],
    volume: [],
  }

  const entries = [...byTs.entries()].sort((a, b) => a[0] - b[0])
  for (const [ts, ref] of entries) {
    const source = ref >= 0 ? current : older
    const index = ref >= 0 ? ref : -1 - ref
    merged.ts.push(ts)
    merged.open.push(source.open[index])
    merged.high.push(source.high[index])
    merged.low.push(source.low[index])
    merged.close.push(source.close[index])
    merged.volume.push(source.volume[index])
  }
  return merged
}
