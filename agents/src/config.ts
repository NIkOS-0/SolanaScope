import "dotenv/config"

const env = process.env.NODE_ENV ?? "development"
const serviceToken = (process.env.SERVICE_TOKEN ?? "").trim()

export type LlmProvider = "openrouter" | "gemini"

export interface LlmConfig {
  provider: LlmProvider
  model: string
  openrouterBaseUrl: string
}

const DEFAULT_MODELS: Record<LlmProvider, string> = {
  openrouter: "deepseek/deepseek-v4.1-flash-1017",
  gemini: "gemini-3.5-flash-lite",
}

export function resolveLlmConfig(env: Record<string, string | undefined>): LlmConfig {
  const raw = (env.LLM_PROVIDER ?? "openrouter").trim().toLowerCase()
  const provider: LlmProvider = raw === "gemini" ? "gemini" : "openrouter"
  // MOZAIK_MODEL is the legacy Gemini-era variable: only honour it in gemini mode.
  const legacyModel = provider === "gemini" ? env.MOZAIK_MODEL : undefined
  const model = (env.LLM_MODEL ?? legacyModel ?? DEFAULT_MODELS[provider]).trim()
  const openrouterBaseUrl = (env.OPENROUTER_BASE_URL ?? "https://openrouter.ai/api/v1")
    .trim()
    .replace(/\/+$/, "")
  return { provider, model, openrouterBaseUrl }
}

const llm = resolveLlmConfig(process.env as Record<string, string | undefined>)

export const config = {
  env,
  isProd: env === "production",
  llmProvider: llm.provider,
  model: llm.model,
  openrouterBaseUrl: llm.openrouterBaseUrl,
  openrouterSiteUrl: (process.env.OPENROUTER_SITE_URL ?? "").trim(),
  openrouterAppName: (process.env.OPENROUTER_APP_NAME ?? "SolanaScope").trim(),
  orchestratorUrl: (process.env.ORCHESTRATOR_URL ?? "http://localhost:8000").replace(/\/+$/, ""),
  serviceToken,
  allowedOrigin: (process.env.ALLOWED_ORIGIN ?? "").trim(),
  openaiCompatBaseUrl:
    process.env.LLM_OPENAI_COMPAT_BASE_URL ?? "https://generativelanguage.googleapis.com/v1beta/openai/",
  port: Number(process.env.PORT ?? 8787),
  rpmLimit: Number(process.env.MODEL_RPM_LIMIT ?? 10),
  maxRetries: Number(process.env.MODEL_MAX_RETRIES ?? 3),
  maxConcurrentUsers: Number(process.env.MAX_CONCURRENT_USERS ?? 4),
}
