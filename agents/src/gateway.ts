import { resolveRuntime, sendMessage, user, type ProgressEvent } from "./runtime"
import { getLastSearchSummary, resetLastSearchSummary, type SearchSummary } from "./tools"

export interface TurnResult {
  answer: string
  summary: SearchSummary | null
}

export class BusyError extends Error {}

let busy = false

export async function runTurn(
  message: string,
  emit: (event: ProgressEvent) => void,
): Promise<TurnResult> {
  if (busy) {
    throw new BusyError("another request is in progress")
  }
  busy = true

  const state = resolveRuntime().state
  resetLastSearchSummary()
  state.emit = emit
  emit({ phase: "start", message: "understanding your request" })

  try {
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

      sendMessage(message, user.getId())
    })

    return { answer, summary: getLastSearchSummary() }
  } finally {
    state.pendingAnswer = undefined
    state.emit = undefined
    busy = false
  }
}
