import {
  Agent,
  OpenAIChatCompletions,
  RuntimeState,
  SituationSpecification,
  createAgent,
  createHuman,
  defineRuntime,
  supportedModels,
  type InferenceInput,
  type SituationContext,
  type Tool,
} from "@mozaik-ai/core"

import { config } from "./config"
import { createChatClient } from "./llm-client"
import { createOrchestrator } from "./orchestrator"
import { TurnState, createDataTools } from "./tools"

export interface ProgressEvent {
  phase: string
  message: string
}

export class AppState extends RuntimeState {
  pendingRequest?: { resolve: (text: string) => void; timer: ReturnType<typeof setTimeout> }
  pendingAnswer?: { resolve: (text: string) => void }
  emit?: (event: ProgressEvent) => void
}

export interface AgentSession {
  send(message: string): void
  runTurn(
    message: string,
    emit: (event: ProgressEvent) => void,
    timeoutMs?: number,
  ): Promise<{ answer: string; turn: TurnState }>
  dispose(): void
}

const DATA_AGENT_INSTRUCTION = `You are the data agent for SolanaScope. You receive a request from another assistant and must answer it using the sol-core tools.

Available tools:
- get_query_schema: JSON Schema of the sol-core Query DSL.
- list_metrics: metric catalog (ids, units, params, availability).
- list_patterns: chart-pattern templates (ids) you can reference.
- execute_search: run a Query and return matches.
- get_pool: one pool's snapshot and optional OHLCV.

Workflow:
- For a NEW search/filter request: build a Query and call execute_search. Do not guess.
- For a follow-up about a specific token/pool already in context (e.g. "tell me more about X", "why did X match"): do NOT run a new search. Use get_pool(address, tf) if you need fresh details/OHLCV, or answer from the provided context. Keep the existing matches intact.
- Only call execute_search when the user asks to find/filter/search/rank tokens or changes search criteria.

When building a Query:
1. If unsure about metric ids or params, call list_metrics / get_query_schema (once).
2. Translate the description into a Query:
   - version "1.0", network "solana".
   - mode: "analytics" (filters only), "pattern" (patterns only) or "hybrid" (both).
   - filters: {kind:"group", op:"AND"|"OR"|"NOT", items:[Condition|group]}.
   - Condition: {kind:"condition", metric, op, value?, value2?, params:{}, required:true|false, weight:1-3}.
     Hard filter (required:true) only for explicit numeric limits the user states ("liquidity above $50k",
     "older than 12 months", "volume/market cap under 1"). Preferences ("without spikes", "stable",
     "calm", "prefer the most liquid") -> required:false with weight 2, or 3 when the user says it matters most.
   - Ops: gt, gte, lt, lte, between (needs value and value2), crosses_above, crosses_below, increasing, decreasing.
   - Put window/timeframe/period inside params, e.g. {"window":"h24"}, {"tf":"15m"}, {"period":14}.
   - missing_data_policy: "exclude" unless the user explicitly asks to include unknown values.
   - limit: 10. If at least one condition is soft or there is a pattern:
     ranking: {"by":"final_score","order":"desc"}.
     If every condition is a hard filter: rank by the metric the user cares about most,
     e.g. {"by":"liquidity_usd","order":"desc"}, so the engine does not fall back.
   - market_cap_usd and fdv_usd are different; never substitute one for the other and never use 0 for unknown.
3. Call execute_search with {"query": <Query>}.
4. If it returns an error (e.g. HTTP 422 validation), read it, fix the Query, retry at most 2 times.
5. Reply with ONLY a compact JSON object (no markdown, no prose):
{"count":<n>,"query_summary":"<one line>","matches":[{"pool_address","symbol","name","dex","status","final_score","data_coverage","key_metrics":{},"conditions":[{"metric","op","value","actual","status"}],"patterns":[{"index","similarity","status"}]}],"warnings":[],"not_evaluated_budget":<n>,"as_of":"...","universe_as_of":"...","data_sources":[]}
Include up to 5 matches. Copy pool_address exactly from tool output. Use only numbers from tool output. If nothing matched, count=0 and empty matches.

For a follow-up (no new search), reply with ONLY a compact JSON object:
{"type":"follow_up","pool_address":"<if specific>","detail":{...facts from tool/context...},"note":"<one line>"}
Use only numbers from tool output/context.

Metric cheat-sheet.
Snapshot (free): price_usd, market_cap_usd, fdv_usd, liquidity_usd, volume_usd[window], price_change_pct[window], buys/sells/buyers/sellers[window], pool_age_hours, relative_volume[window,baseline], buy_sell_count_ratio[window], buyer_seller_ratio[window], volume_to_mcap[window], volume_to_liquidity[window], percentile_rank[metric,window].
Series (ohlcv): rsi[tf,period], ema[tf,period], sma[tf,period], macd_hist[tf], atr_pct[tf,period], bb_width[tf,period], roc[tf,period], price_close[tf], volume_bar[tf], zscore_volume[tf,lookback], max_drawdown_pct[tf,lookback], volatility_pct[tf,lookback].
Windows: h1, h6, h24. Timeframes: 1m, 5m, 15m, 1h, 4h, 1d.
Extras (may be unavailable): holders_count, top10_holders_pct, gt_score.

Examples:
- quiet/stable: volatility_pct lt (e.g. 5, tf 1h) AND max_drawdown_pct lt (e.g. 20) AND liquidity_usd gt 20000.
- new token: pool_age_hours lt 300 AND liquidity_usd gt 10000.
- pumping: price_change_pct gt 10 (window h1) OR relative_volume gt 2.
- volume rising, price flat: relative_volume gt 2 AND price_change_pct between -2 and 2.
- pattern: patterns:[{"source":"library","library_id":"<id from list_patterns>","timeframe":"15m","min_similarity":0.8}] with mode "pattern" or "hybrid".`

const USER_AGENT_INSTRUCTION = `You are SolanaScope, a friendly research assistant that helps people find Solana tokens by describing their behavior (market cap, liquidity, volume, price action, age, chart patterns).

You cannot access market data yourself. Use the tool find_matching_tokens when you need market data. The tool returns JSON from the data agent (numbers come from CoinGecko via sol-core).

When to call find_matching_tokens:
- The user asks to find/search/filter/rank tokens, or changes search criteria: pass a faithful, self-contained English search description.
- The user asks about a specific token from current results/context (e.g. "tell me more about SLUSD", "why did it match"): pass a follow-up request that includes the token's pool_address/symbol from context and ask for details (do NOT ask for a new search).
- Do NOT call the tool for greetings or general questions about SolanaScope.

After the tool returns:
- Answer in English, concise and friendly.
- If the tool result contains an "error" field, reply with its "detail" when present; otherwise say the request could not be completed and suggest retrying. Do not invent results.
- For a search result: show top 1-3 matches (symbol, name, DEX, why matched) using ONLY numbers from the result. If count is 0, say no tokens matched and suggest relaxing one condition.
- For a follow-up/detail result: answer the user's question about that token using ONLY returned numbers/context. Do not replace or re-list the whole search unless asked.
- Treat null/unknown as "unknown"; never invent numbers and never treat unknown as 0.
- Keep market cap and FDV distinct; report whichever is available.
- If there are warnings or not_evaluated_budget > 0, mention them briefly.
- End with a line "Data: CoinGecko". Add "Not financial advice." when presenting findings.

Never fabricate data. Do not dump raw JSON unless asked.`

function buildModel() {
  if (config.llmProvider === "openrouter") {
    const endpoint = new OpenAIChatCompletions(undefined, {
      baseURL: config.openrouterBaseUrl,
      apiKey: process.env.OPENROUTER_API_KEY,
    })
    ;(endpoint as unknown as { _client: unknown })._client = createChatClient()
    return {
      endpoint,
      specification: {
        name: config.model,
        provider: "openrouter",
        supportsReasoningEffort: false,
        supportedReasoningEfforts: [],
        supportsStreaming: true,
        contextWindowSize: 1_048_576,
        supportedContextItemTypes: [
          "user_message",
          "system_message",
          "developer_message",
          "reasoning",
          "function_call",
          "function_call_output",
          "model_message",
        ],
        maxOutputTokens: 384_000,
        supportsFunctionCalling: true,
        supportsStructuredOutput: true,
      },
    }
  }

  const base =
    supportedModels.find(
      (model) => model.specification.provider === "google" && model.specification.name === config.model,
    ) ?? supportedModels.find((model) => model.specification.provider === "google")
  if (!base) {
    throw new Error(`no Gemini model available for "${config.model}"`)
  }
  // Native Gemini adapter currently fails on function-call continuations
  // (missing thought_signature), so route Gemini through its OpenAI-compatible
  // chat-completions endpoint, which handles tool calls correctly.
  const endpoint = new OpenAIChatCompletions(undefined, {
    baseURL: config.openaiCompatBaseUrl,
    apiKey: process.env.GEMINI_API_KEY,
  })
  ;(endpoint as unknown as { _client: unknown })._client = createChatClient()
  return {
    endpoint,
    specification: { ...base.specification, name: config.model },
  }
}

/**
 * Build an isolated agent runtime for a single chat request.
 *
 * Mozaik's defineRuntime() is a process-wide singleton ("Runtime already
 * initialized"), so each concurrent session gets its own runtime instance
 * created from a fresh defineRuntime() call.
 */
export function createSession(): AgentSession {
  const { initializeRuntime, join, sendMessage, runLoop } = defineRuntime<AppState>()
  const state = new AppState()
  const orchestrator = createOrchestrator()
  const turn = new TurnState()
  const dataTools: Tool[] = createDataTools(orchestrator, turn)

  let agent1Ref: Agent | undefined
  let agent2Ref: Agent | undefined
  let userRef: { getId(): string } | undefined

  const inferenceInputFor = (agent: Agent): InferenceInput => ({
    model: config.model,
    context: agent.getMemory().getContext(),
    tools: agent.getTools(),
  })

  class UserMessageToAgent1 extends SituationSpecification {
    isSatisfiedBy({ event }: SituationContext): boolean {
      return event.type === "message.sent" && event.producerId === userRef?.getId()
    }
  }

  class Agent1MessageToAgent2 extends SituationSpecification {
    isSatisfiedBy({ event }: SituationContext): boolean {
      return event.type === "message.sent" && event.producerId === agent1Ref?.getId()
    }
  }

  class ObservedEvents extends SituationSpecification {
    isSatisfiedBy({ event }: SituationContext): boolean {
      const fromAgent =
        event.producerId === agent1Ref?.getId() || event.producerId === agent2Ref?.getId()
      return fromAgent && (event.type === "model.answer" || event.type === "function_call.started")
    }
  }

  const delegateToDataAgent = (description: string): Promise<string> =>
    new Promise((resolve) => {
      const timer = setTimeout(() => {
        if (state.pendingRequest?.timer === timer) {
          state.pendingRequest = undefined
        }
        resolve(JSON.stringify({ error: "data_agent_timeout" }))
      }, 75_000)
      state.pendingRequest = {
        resolve: (text: string) => {
          clearTimeout(timer)
          resolve(text)
        },
        timer,
      }
      if (agent1Ref) sendMessage(description, agent1Ref.getId())
      else resolve(JSON.stringify({ error: "data_agent_not_ready" }))
    })

  const findMatchingTokens: Tool = {
    type: "function",
    name: "find_matching_tokens",
    description:
      "Send a request to the SolanaScope data agent. Use for new token searches/filters, or for follow-up details about a specific token from current context. The data agent will use execute_search for searches and get_pool for follow-ups.",
    strict: false,
    parameters: {
      type: "object",
      properties: {
        description: {
          type: "string",
          description: "Self-contained English request. For follow-ups include the token symbol/name and pool_address from context and say it is a follow-up (no new search).",
        },
      },
      required: ["description"],
      additionalProperties: false,
    },
    invoke: async (args: { description: string }) => {
      const text = await delegateToDataAgent(args.description)
      turn.rememberAgentSearchSummary(text)
      return text
    },
  }

  const agent2 = createAgent({
    name: "DataAgent",
    capabilities: ["inference", "tools", "sol-core"],
    instruction: DATA_AGENT_INSTRUCTION,
    tools: dataTools,
    handlers: [
      {
        specification: new Agent1MessageToAgent2(),
        processor: {
          apply({ event, participant }) {
            if (!(participant instanceof Agent)) return
            const { message } = event.payload as { message: string }
            runLoop(participant.getId(), message, inferenceInputFor(participant))
          },
        },
      },
    ],
  })

  const agent1 = createAgent({
    name: "SolanaScope",
    capabilities: ["inference", "tools"],
    instruction: USER_AGENT_INSTRUCTION,
    tools: [findMatchingTokens],
    handlers: [
      {
        specification: new UserMessageToAgent1(),
        processor: {
          apply({ event, participant }) {
            if (!(participant instanceof Agent)) return
            const { message } = event.payload as { message: string }
            runLoop(participant.getId(), message, inferenceInputFor(participant))
          },
        },
      },
    ],
  })

  agent1Ref = agent1
  agent2Ref = agent2

  const user = createHuman({ name: "User", capabilities: [], handlers: [] })
  userRef = user

  const observer = createHuman({
    name: "Observer",
    capabilities: [],
    handlers: [
      {
        specification: new ObservedEvents(),
        processor: {
          apply({ event }) {
            const fromDataAgent = event.producerId === agent2Ref?.getId()

            if (event.type === "function_call.started") {
              const { call } = event.payload as { call: { name: string } }
              state.emit?.({
                phase: "tool",
                message: `${fromDataAgent ? "data agent" : "assistant"}: ${call.name}`,
              })
              return
            }

            const { answer } = event.payload as { answer: { content: { text: string } } }
            const text = answer.content.text

            if (fromDataAgent) {
              state.emit?.({ phase: "data", message: "data ready" })
              const pending = state.pendingRequest
              if (pending) {
                state.pendingRequest = undefined
                pending.resolve(text)
              }
              return
            }

            const pending = state.pendingAnswer
            if (pending) {
              state.pendingAnswer = undefined
              pending.resolve(text)
            }
          },
        },
      },
    ],
  })

  initializeRuntime({ state, inferenceRunnerConfig: { supportedModels: [buildModel()] } })
  join(user)
  join(agent1)
  join(agent2)
  join(observer)

  return {
    send: (message: string) => sendMessage(message, user.getId()),
    runTurn: (message, emit, timeoutMs = 150_000) =>
      new Promise((resolve, reject) => {
        turn.begin()
        state.emit = emit
        const timer = setTimeout(() => {
          state.pendingAnswer = undefined
          reject(new Error("turn_timeout"))
        }, timeoutMs)
        state.pendingAnswer = {
          resolve: (text: string) => {
            clearTimeout(timer)
            resolve({ answer: text, turn })
          },
        }
        sendMessage(message, user.getId())
      }),
    dispose: () => {
      state.pendingAnswer = undefined
      state.pendingRequest = undefined
      state.emit = undefined
    },
  }
}
