export type InlineSegment =
  | { type: "text"; text: string }
  | { type: "bold"; text: string }
  | { type: "italic"; text: string }
  | { type: "code"; text: string }
  | { type: "link"; text: string; href: string }

const TOKEN_RE =
  /(\*\*[^*\n]+\*\*|__[^_\n]+__|\*[^*\n]+\*|_[^_\n]+_|`[^`\n]+`|\[[^\]\n]+\]\([^)\s]+\))/g

const SAFE_HREF = /^https?:\/\//i

/**
 * Split a plain-text string into inline markdown segments.
 * Never produces HTML, so it is safe to render with React elements.
 */
export function parseInline(input: string): InlineSegment[] {
  const segments: InlineSegment[] = []
  let lastIndex = 0

  for (const match of input.matchAll(TOKEN_RE)) {
    const token = match[0]
    const index = match.index ?? 0
    if (index > lastIndex) {
      segments.push({ type: "text", text: input.slice(lastIndex, index) })
    }

    if (token.startsWith("**") || token.startsWith("__")) {
      segments.push({ type: "bold", text: token.slice(2, -2) })
    } else if (token.startsWith("`")) {
      segments.push({ type: "code", text: token.slice(1, -1) })
    } else if (token.startsWith("[")) {
      const linkMatch = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token)
      if (linkMatch && SAFE_HREF.test(linkMatch[2])) {
        segments.push({ type: "link", text: linkMatch[1], href: linkMatch[2] })
      } else {
        // Unsafe or malformed link: keep the original text.
        segments.push({ type: "text", text: token })
      }
    } else {
      segments.push({ type: "italic", text: token.slice(1, -1) })
    }

    lastIndex = index + token.length
  }

  if (lastIndex < input.length) {
    segments.push({ type: "text", text: input.slice(lastIndex) })
  }
  return segments
}
