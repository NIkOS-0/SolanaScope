import { ApiError } from "../api/client"

export interface FriendlyError {
  message: string
  action?: "login" | "recover"
}

export function friendlyAuthError(cause: unknown): FriendlyError {
  if (cause instanceof ApiError) {
    if (cause.status === 409) {
      return {
        message:
          "An account with this email already exists. Sign in instead, or reset your password if you forgot it.",
        action: "login",
      }
    }
    if (cause.status === 401) {
      return { message: "Wrong email or password." }
    }
    if (cause.status === 429) {
      return { message: "Too many attempts. Try again in a minute." }
    }
    if (cause.status === 503) {
      return { message: "Authentication is temporarily unavailable. Try again shortly." }
    }
    return { message: cause.message }
  }
  return { message: cause instanceof Error ? cause.message : "Something went wrong." }
}
