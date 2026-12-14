import { describe, expect, it } from "vitest"

import { mergeOhlcv } from "./ohlcv"
import type { PoolOhlcv } from "../types"

function page(ts: number[]): PoolOhlcv {
  return {
    timeframe: "1h",
    ts,
    open: ts.map((t) => t + 0.1),
    high: ts.map((t) => t + 0.2),
    low: ts.map((t) => t - 0.2),
    close: ts.map((t) => t + 0.3),
    volume: ts.map((t) => t * 10),
  }
}

describe("mergeOhlcv", () => {
  it("prepends older candles", () => {
    const merged = mergeOhlcv(page([1, 2, 3]), page([4, 5, 6]))
    expect(merged.ts).toEqual([1, 2, 3, 4, 5, 6])
    expect(merged.close).toEqual([1.3, 2.3, 3.3, 4.3, 5.3, 6.3])
    expect(merged.volume).toEqual([10, 20, 30, 40, 50, 60])
  })

  it("de-duplicates overlapping timestamps, keeping current values", () => {
    const older = page([1, 2, 3])
    older.close = [100, 100, 100]
    const current = page([3, 4])
    const merged = mergeOhlcv(older, current)

    expect(merged.ts).toEqual([1, 2, 3, 4])
    expect(merged.close[2]).toBe(3.3)
  })

  it("sorts out-of-order pages", () => {
    const merged = mergeOhlcv(page([2, 5]), page([1, 7]))
    expect(merged.ts).toEqual([1, 2, 5, 7])
  })

  it("returns the current page when the older page is empty", () => {
    const merged = mergeOhlcv(page([]), page([4, 5]))
    expect(merged.ts).toEqual([4, 5])
  })
})
