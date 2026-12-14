import { describe, expect, it } from "vitest"

import { resolveLlmConfig } from "../src/config"

describe("resolveLlmConfig", () => {
  it("defaults to DeepSeek via OpenRouter", () => {
    expect(resolveLlmConfig({})).toEqual({
      provider: "openrouter",
      model: "deepseek/deepseek-v4.1-flash-1017",
      openrouterBaseUrl: "https://openrouter.ai/api/v1",
    })
  })

  it("supports the Gemini fallback", () => {
    const cfg = resolveLlmConfig({ LLM_PROVIDER: "gemini" })
    expect(cfg.provider).toBe("gemini")
    expect(cfg.model).toBe("gemini-3.5-flash-lite")
  })

  it("honours explicit model and base URL overrides", () => {
    const cfg = resolveLlmConfig({
      LLM_PROVIDER: " OpenRouter ",
      LLM_MODEL: "deepseek/other",
      OPENROUTER_BASE_URL: "https://example.com/api/v1///",
    })
    expect(cfg).toEqual({
      provider: "openrouter",
      model: "deepseek/other",
      openrouterBaseUrl: "https://example.com/api/v1",
    })
  })

  it("ignores the legacy MOZAIK_MODEL outside gemini mode", () => {
    expect(resolveLlmConfig({ MOZAIK_MODEL: "legacy-model" }).model).toBe("deepseek/deepseek-v4.1-flash-1017")
    expect(resolveLlmConfig({ LLM_PROVIDER: "gemini", MOZAIK_MODEL: "legacy-model" }).model).toBe("legacy-model")
  })

  it("prefers LLM_MODEL over MOZAIK_MODEL", () => {
    expect(
      resolveLlmConfig({ LLM_PROVIDER: "gemini", LLM_MODEL: "new-model", MOZAIK_MODEL: "legacy-model" }).model,
    ).toBe("new-model")
  })
})
