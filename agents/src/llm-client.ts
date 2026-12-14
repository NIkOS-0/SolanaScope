import OpenAI from "openai"

import { config } from "./config"
import { createGeminiClient } from "./gemini-client"

export function hasLlmKey(): boolean {
  return config.llmProvider === "gemini"
    ? Boolean(process.env.GEMINI_API_KEY)
    : Boolean(process.env.OPENROUTER_API_KEY)
}

/**
 * One OpenAI-compatible client per call, so concurrent sessions never share state.
 * Gemini needs a custom fetch (thought signatures); OpenRouter is plain OpenAI.
 */
export function createChatClient(): OpenAI {
  if (config.llmProvider === "gemini") {
    return createGeminiClient(config.openaiCompatBaseUrl, process.env.GEMINI_API_KEY)
  }
  return new OpenAI({
    baseURL: config.openrouterBaseUrl,
    apiKey: process.env.OPENROUTER_API_KEY,
    defaultHeaders: {
      ...(config.openrouterSiteUrl ? { "HTTP-Referer": config.openrouterSiteUrl } : {}),
      "X-Title": config.openrouterAppName,
    },
  })
}
