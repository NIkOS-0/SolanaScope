import { describe, expect, it } from "vitest"

import { toChatMessages } from "./chatHistory"

describe("toChatMessages", () => {
  it("maps stored messages in order", () => {
    const result = toChatMessages([
      { id: "1", role: "user", content: "hello", created_at: "2026-01-01T00:00:00Z" },
      { id: "2", role: "assistant", content: "hi there", created_at: "2026-01-01T00:00:05Z" },
    ])
    expect(result).toEqual([
      { id: "1", role: "user", text: "hello" },
      { id: "2", role: "assistant", text: "hi there" },
    ])
  })

  it("drops unknown roles", () => {
    const result = toChatMessages([
      { id: "1", role: "system", content: "internal", created_at: "2026-01-01T00:00:00Z" },
      { id: "2", role: "user", content: "hello", created_at: "2026-01-01T00:00:01Z" },
    ])
    expect(result).toEqual([{ id: "2", role: "user", text: "hello" }])
  })

  it("handles an empty history", () => {
    expect(toChatMessages([])).toEqual([])
  })
})
