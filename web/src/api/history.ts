import type { ChatSessionDetail, ChatSessionMeta, StoredMessage } from "../types"
import { apiFetch } from "./client"

export const historyApi = {
  listSessions: () => apiFetch<ChatSessionMeta[]>("/api/chat/sessions"),
  getSession: (id: string) => apiFetch<ChatSessionDetail>(`/api/chat/sessions/${encodeURIComponent(id)}`),
  getMessages: (id: string) => apiFetch<StoredMessage[]>(`/api/chat/sessions/${encodeURIComponent(id)}/messages`),
  deleteSession: (id: string) =>
    apiFetch<{ status: string }>(`/api/chat/sessions/${encodeURIComponent(id)}`, { method: "DELETE" }),
}
