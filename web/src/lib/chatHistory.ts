import type { ChatMessage, StoredMessage } from "../types"

/** Map persisted messages into chat bubbles, dropping unknown roles. */
export function toChatMessages(stored: StoredMessage[]): ChatMessage[] {
  const messages: ChatMessage[] = []
  for (const message of stored) {
    if (message.role === "user" || message.role === "assistant") {
      messages.push({ id: message.id, role: message.role, text: message.content })
    }
  }
  return messages
}
