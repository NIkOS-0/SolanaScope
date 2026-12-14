import "dotenv/config"

const env = process.env.NODE_ENV ?? "development"
const serviceToken = (process.env.SERVICE_TOKEN ?? "").trim()

export const config = {
  env,
  isProd: env === "production",
  model: process.env.MOZAIK_MODEL ?? "gemini-3.5-flash-lite",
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
