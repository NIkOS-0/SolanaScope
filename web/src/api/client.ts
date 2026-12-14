// Empty base = same origin: Caddy proxies /api in production, Vite proxies it in dev.
const baseUrl = (import.meta.env.VITE_API_URL ?? "").replace(/\/+$/, "")

export const apiConfig = { baseUrl }

interface ApiErrorPayload {
  detail?: string
  message?: string
  error?: string
}

export class ApiError extends Error {
  status: number

  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

export async function apiFetch<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  let response: Response
  try {
    response = await fetch(`${baseUrl}${path}`, {
      credentials: "include",
      ...init,
      headers: {
        ...(init.body ? { "Content-Type": "application/json" } : {}),
        ...(init.headers ?? {}),
      },
    })
  } catch (cause) {
    if ((cause as Error)?.name === "AbortError") throw cause
    throw new ApiError(0, `Cannot reach the server at ${baseUrl}.`)
  }

  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as ApiErrorPayload | null
    throw new ApiError(
      response.status,
      payload?.detail ?? payload?.message ?? payload?.error ?? `Request failed (${response.status})`,
    )
  }

  if (response.status === 204) return undefined as T
  return (await response.json()) as T
}
