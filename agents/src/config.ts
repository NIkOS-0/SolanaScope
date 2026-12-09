import "dotenv/config"

export const config = {
  model: process.env.MOZAIK_MODEL ?? "gemini-3.5-flash-lite",
  orchestratorUrl: (process.env.ORCHESTRATOR_URL ?? "http://localhost:8000").replace(/\/+$/, ""),
  serviceToken: process.env.SERVICE_TOKEN ?? "dev-service-token",
  openaiCompatBaseUrl:
    process.env.LLM_OPENAI_COMPAT_BASE_URL ?? "https://generativelanguage.googleapis.com/v1beta/openai/",
  port: Number(process.env.PORT ?? 8787),
  rpmLimit: Number(process.env.MODEL_RPM_LIMIT ?? 10),
  maxRetries: Number(process.env.MODEL_MAX_RETRIES ?? 3),
}
