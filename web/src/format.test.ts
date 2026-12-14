import { describe, expect, it } from "vitest"

import { formatWarning } from "./format"

describe("formatWarning", () => {
  it("explains the liquidity ranking fallback", () => {
    expect(formatWarning("ranking_fallback_liquidity")).toMatch(/sorted by liquidity/i)
  })

  it("humanizes unknown warnings", () => {
    expect(formatWarning("universe_stale")).toBe("Universe stale")
  })
})
