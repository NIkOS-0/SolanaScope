import { answerFollowup } from "./followupAnswer"
import { resolveFollowupIntent } from "./followup"
import { orchestrator } from "./orchestrator"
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
    const intent = resolveFollowupIntent(message, context)
    if (intent.kind === "follow_up" && intent.target?.pool_address) {
      const targets = (intent.targets && intent.targets.length > 0 ? intent.targets : [intent.target]).slice(0, 3)
      console.log(`[agents] followup_resolved reason=${intent.reason} targets=${targets.map((t) => t.symbol || t.pool_address).join(",")} tf=${intent.tf ?? "1h"}`)
      emit({ phase: "route", message: `follow-up: ${targets.map((t) => t.symbol || t.pool_address).join(", ")}` })
      const poolResults = await Promise.all(
        targets.map(async (target) => ({ target, res: await orchestrator.getPoolResult(target.pool_address, intent.tf ?? "1h") })),
      )
      const [primary, ...rest] = poolResults
      const answer = await answerFollowup({
        message,
        target: primary.target,
        pool: primary.res.ok ? (primary.res.data as any) : null,
        poolError: primary.res.ok ? null : `pool_fetch_failed:${primary.res.status}`,
        extraTargets: rest.map((item) => ({
          target: item.target,
          pool: item.res.ok ? (item.res.data as any) : null,
          poolError: item.res.ok ? null : `pool_fetch_failed:${item.res.status}`,
        })),
        emit,
      })
      return { answer, summary: null }
    }

    console.log(`[agents] fallback_search reason=${intent.reason}${intent.target ? ` target=${intent.target.symbol || intent.target.pool_address}` : ""}`)

    const routeHint =
      intent.reason === "explicit_search_with_target"
        ? "[Routing note] User mentioned a current token but asked for a new search/comparison. Run a new search; do not treat as a follow-up.\n\n"
        : intent.reason === "ambiguous"
          ? "[Routing note] Token reference was ambiguous. Ask a brief clarification or proceed with search only if clearly requested.\n\n"
          : ""
    const messageWithContext = `${routeHint}${formatContext(context)}${message}`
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
