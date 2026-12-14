import { Fragment } from "react"

import { parseInline } from "../lib/markdown"

export function MarkdownText({ text }: { text: string }) {
  return (
    <>
      {parseInline(text).map((segment, index) => {
        switch (segment.type) {
          case "bold":
            return <strong key={index}>{segment.text}</strong>
          case "italic":
            return <em key={index}>{segment.text}</em>
          case "code":
            return (
              <code key={index} className="inline-code">
                {segment.text}
              </code>
            )
          case "link":
            return (
              <a key={index} href={segment.href} target="_blank" rel="noreferrer noopener">
                {segment.text}
              </a>
            )
          default:
            return <Fragment key={index}>{segment.text}</Fragment>
        }
      })}
    </>
  )
}
