import type { ChatContext, ChatContextMatch } from "./gateway"

export interface FollowupIntent {
  kind: "follow_up" | "search"
  reason: string
  target?: ChatContextMatch
  targets?: ChatContextMatch[]
  tf?: string
}

const TF_RE = /\b(1m|5m|15m|1h|4h|1d)\b/i

const SEARCH_VERBS_RE =
  /\b(find|search|show|list|filter|rank|scan|look\s+for|discover|screen|give\s+me|suggest|recommend)\b/i

const SEARCH_CRITERIA_RE =
  /\b(tokens?|pools?|coins?)\b.*\b(with|where|above|below|under|over|between|at\s+least|more\s+than|less\s+than|greater|higher|lower|new|old|fresh|pumping|dumping|quiet|stable|volatile|similar|like)\b|\b(top|best|highest|lowest|most|least)\b\s+\b\d+|\b(similar\s+to|like\s+this|alternatives?\s+to|compare\s+.*\bto\b)\b/i

const DEICTIC_RE = /\b(this|that|it|same|selected|current|this\s+one|that\s+one|этот|эта|это|этого|токен|монет[ауые]|выбранн\w+)\b/i

function normalize(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9а-яё]+/gi, " ").trim()
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
}

function containsToken(haystack: string, needle: string): boolean {
  const n = normalize(needle)
  if (!n) return false
  const h = ` ${normalize(haystack)} `
  const re = new RegExp(`(^| )${escapeRegExp(n)}( |$)`, "i")
  return re.test(h)
}

function extractTf(message: string): string | undefined {
  const m = message.match(TF_RE)
  return m ? m[1].toLowerCase() : undefined
}

function hasExplicitSearchIntent(message: string): boolean {
  if (SEARCH_VERBS_RE.test(message)) return true
  if (SEARCH_CRITERIA_RE.test(message)) return true
  // explicit criteria operators with numbers are usually a search/filter request
  if (/\b(above|below|under|over|between|>=|<=|>|<)\b.{0,20}\d/.test(message)) return true
  return false
}

function resolveByMention(message: string, matches: ChatContextMatch[]): ChatContextMatch[] {
  const hits = matches.filter((m) => {
    if (m.pool_address && message.toLowerCase().includes(m.pool_address.toLowerCase())) return true
    if (m.symbol && containsToken(message, m.symbol)) return true
    // name match only when name is specific enough
    if (m.name && normalize(m.name).length >= 4 && containsToken(message, m.name)) return true
    return false
  })
  const uniq = new Map<string, ChatContextMatch>()
  for (const hit of hits) uniq.set(hit.pool_address, hit)
  return [...uniq.values()]
}

export function resolveFollowupIntent(message: string, context?: ChatContext): FollowupIntent {
  const matches = (context?.matches ?? []).filter((m) => Boolean(m.pool_address)).slice(0, 8)
  const selected = context?.selected?.pool_address ? context.selected : undefined
  const tf = extractTf(message)

  const mentioned = resolveByMention(message, matches)
  const deictic = DEICTIC_RE.test(message)
  const explicitSearch = hasExplicitSearchIntent(message)

  if (mentioned.length > 0 && !explicitSearch) {
    return {
      kind: "follow_up",
      reason: mentioned.length === 1 ? "mentioned_token" : "mentioned_tokens",
      target: mentioned[0],
      targets: mentioned,
      tf,
    }
  }

  let target: ChatContextMatch | undefined
  let targetReason = ""
  if (selected && (deictic || matches.length === 1)) {
    target = selected
    targetReason = deictic ? "selected_deictic" : "only_match"
  } else if (deictic && !explicitSearch && selected) {
    target = selected
    targetReason = "selected_fallback"
  }

  if (target && !explicitSearch) {
    return { kind: "follow_up", reason: targetReason, target, targets: [target], tf }
  }

  if (explicitSearch) {
    return {
      kind: "search",
      reason: mentioned.length > 0 ? "explicit_search_with_target" : "explicit_search",
      target: mentioned[0] ?? target,
      targets: mentioned.length > 0 ? mentioned : target ? [target] : undefined,
      tf,
    }
  }
  if (!target && mentioned.length === 0) return { kind: "search", reason: "no_target", tf }
  return { kind: "search", reason: "ambiguous", target, targets: target ? [target] : undefined, tf }
}
