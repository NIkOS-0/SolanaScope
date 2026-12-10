const AUTH_PATTERN = /API key not valid|API_KEY_INVALID|unauthorized|401|403/i
const RATE_PATTERN = /429|quota|rate.?limit|RESOURCE_EXHAUSTED/i
const OVERLOAD_PATTERN =
  /\b5\d{2}\b|service.?unavailable|overloaded|UNAVAILABLE|InternalServerError|Bad Gateway|Gateway Timeout/i

function statusOf(reason: unknown): number | null {
  if (typeof reason !== "object" || reason === null) return null
  const status = (reason as { status?: unknown }).status
  return typeof status === "number" ? status : null
}

export function friendlyFailureMessage(reason: unknown): string {
  const status = statusOf(reason)
  const text = reason instanceof Error ? reason.message : String(reason)

  if (status === 401 || status === 403 || AUTH_PATTERN.test(text)) {
    return "LLM authentication failed. Check GEMINI_API_KEY in agents/.env."
  }
  if ((status !== null && status >= 500) || OVERLOAD_PATTERN.test(text)) {
    return "The service is temporarily overloaded. Please try again."
  }
  if (status === 429 || RATE_PATTERN.test(text)) {
    return "Gemini rate limit or quota reached. Please retry in a moment."
  }
  return "Something went wrong while processing the request. Please try again."
}
