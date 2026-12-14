import { apiFetch } from "./client"

export interface AuthUser {
  id: string
  display_name: string | null
}

export const authApi = {
  me: () => apiFetch<AuthUser>("/api/auth/me"),
  register: (email: string, password: string) =>
    apiFetch<{ status: string }>("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),
  login: (email: string, password: string) =>
    apiFetch<AuthUser>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),
  recover: (email: string) =>
    apiFetch<{ status: string }>("/api/auth/recover", {
      method: "POST",
      body: JSON.stringify({ email }),
    }),
  reset: (accessToken: string, password: string) =>
    apiFetch<{ status: string }>("/api/auth/reset", {
      method: "POST",
      body: JSON.stringify({ access_token: accessToken, password }),
    }),
  logout: () => apiFetch<{ status: string }>("/api/auth/logout", { method: "POST" }),
}
