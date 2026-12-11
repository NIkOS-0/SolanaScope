import { resolveRuntime, sendMessage, user, type ProgressEvent } from "./runtime"
import { beginSearchTurn, didSearchRunThisTurn, getLastSearchSummary, type SearchSummary } from "./tools"

export interface ChatContextMatch {
  pool_address: string
  symbol: string
  name: string
  dex: string
}

export interface ChatContext {
  selected?: ChatContextMatch | null
  matches?: ChatContextMatch[]
}

export interface TurnResult {
  answer: string
  summary: SearchSummary | null
}

export class BusyError extends Error {}

let busy = false

function formatContext(context?: ChatContext): string {
  if (!context) return ""
  const lines: string[] = []
  if (context.selected?.pool_address) {
    lines.push(
      `Selected token: ${context.selected.symbol || "?"} (${context.selected.name || "?"}) dex=${context.selected.dex || "?"} pool_address=${context.selected.pool_address}`,
    )
  }
  if (context.matches && context.matches.length > 0) {
    lines.push("Current matches:")
    for (const m of context.matches.slice(0, 8)) {
      lines.push(`- ${m.symbol || "?"} (${m.name || "?"}) dex=${m.dex || "?"} pool_address=${m.pool_address}`)
    }
  }
  if (lines.length === 0) return ""
  return `[Context]\n${lines.join("\n")}\n\n[User message]\n`
}

export async function runTurn(
  message: string,
  emit: (event: ProgressEvent) => void,
  context?: ChatContext,
): Promise<TurnResult> {
  if (busy) {
    throw new BusyError("another request is in progress")
  }
  busy = true

  const state = resolveRuntime().state
  beginSearchTurn()
  state.emit = emit
  emit({ phase: "start", message: "understanding your request" })

  try {
    const messageWithContext = `${formatContext(context)}${message}`
    const answer = await new Promise<string>((resolve, reject) => {
      const timer = setTimeout(() => {
        state.pendingAnswer = undefined
        reject(new Error("turn_timeout"))
      }, 150_000)

      state.pendingAnswer = {
        resolve: (text: string) => {
          clearTimeout(timer)
          resolve(text)
        },
      }

      sendMessage(messageWithContext, user.getId())
    })

    return { answer, summary: didSearchRunThisTurn() ? getLastSearchSummary() : null }
  } finally {
    state.pendingAnswer = undefined
    state.emit = undefined
    busy = false
  }
}
