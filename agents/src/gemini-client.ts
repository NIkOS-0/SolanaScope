import OpenAI from "openai"

interface ToolCall {
  id?: string
  function?: { name?: string; arguments?: string }
  extra_content?: { google?: { thought_signature?: string } }
}

export function createGeminiClient(baseURL: string, apiKey: string | undefined): OpenAI {
  // Per-client so concurrent sessions never share or leak thought signatures.
  const thoughtSignatures = new Map<string, string>()

  const signedFetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    let requestInit = init

    if (typeof init?.body === "string") {
      try {
        const body = JSON.parse(init.body) as {
          messages?: Array<{ role?: string; tool_calls?: ToolCall[] }>
        }
        let patched = false
        for (const message of body.messages ?? []) {
          if (message.role !== "assistant" || !message.tool_calls) continue
          for (const call of message.tool_calls) {
            const signature = call.id ? thoughtSignatures.get(call.id) : undefined
            if (!signature) continue
            call.extra_content = {
              ...call.extra_content,
              google: { ...call.extra_content?.google, thought_signature: signature },
            }
            patched = true
          }
        }
        if (patched) requestInit = { ...init, body: JSON.stringify(body) }
      } catch {
        // leave non-JSON bodies untouched
      }
    }

    const response = await fetch(input, requestInit)

    try {
      const payload = (await response.clone().json()) as {
        choices?: Array<{ message?: { tool_calls?: ToolCall[] } }>
      }
      for (const choice of payload.choices ?? []) {
        for (const call of choice.message?.tool_calls ?? []) {
          const signature = call.extra_content?.google?.thought_signature
          if (signature && call.id) thoughtSignatures.set(call.id, signature)
        }
      }
    } catch {
      // streaming or non-JSON responses carry no signatures
    }

    return response
  }

  return new OpenAI({ baseURL, apiKey, fetch: signedFetch })
}
