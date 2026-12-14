import { describe, expect, it } from "vitest"

import { parseInline } from "./markdown"

describe("parseInline", () => {
  it("renders **bold** as a bold segment", () => {
    expect(parseInline("made on **solana** today")).toEqual([
      { type: "text", text: "made on " },
      { type: "bold", text: "solana" },
      { type: "text", text: " today" },
    ])
  })

  it("renders __bold__, *italic*, _italic_ and `code`", () => {
    expect(parseInline("__a__ *b* _c_ `d`")).toEqual([
      { type: "bold", text: "a" },
      { type: "text", text: " " },
      { type: "italic", text: "b" },
      { type: "text", text: " " },
      { type: "italic", text: "c" },
      { type: "text", text: " " },
      { type: "code", text: "d" },
    ])
  })

  it("keeps http(s) links and drops unsafe ones", () => {
    expect(parseInline("[ok](https://example.com)")).toEqual([
      { type: "link", text: "ok", href: "https://example.com" },
    ])
    const unsafe = parseInline("[bad](javascript:alert(1))")
    expect(unsafe.some((segment) => segment.type === "link")).toBe(false)
    expect(unsafe.map((segment) => segment.text).join("")).toBe("[bad](javascript:alert(1))")
  })

  it("leaves plain text untouched", () => {
    expect(parseInline("no markup here")).toEqual([{ type: "text", text: "no markup here" }])
  })

  it("does not span newlines", () => {
    const text = "**open\nclose**"
    expect(parseInline(text)).toEqual([{ type: "text", text }])
  })
})
