import { useEffect, useRef, useState } from "react"

import { formatRelativeTime } from "../format"
import type { ChatSessionMeta } from "../types"

interface HistoryMenuProps {
  sessions: ChatSessionMeta[]
  activeId: string | null
  onOpen: (id: string) => void
  onDelete: (id: string) => void
  disabled?: boolean
}

export function HistoryMenu({ sessions, activeId, onOpen, onDelete, disabled }: HistoryMenuProps) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false)
    }
    document.addEventListener("mousedown", onPointerDown)
    document.addEventListener("keydown", onKeyDown)
    return () => {
      document.removeEventListener("mousedown", onPointerDown)
      document.removeEventListener("keydown", onKeyDown)
    }
  }, [open])

  const handleDelete = (session: ChatSessionMeta) => {
    const label = session.title || "this conversation"
    if (window.confirm(`Delete "${label}"? This cannot be undone.`)) onDelete(session.id)
  }

  return (
    <div className="history-menu" ref={rootRef}>
      <button
        type="button"
        className="link-button small"
        aria-expanded={open}
        aria-haspopup="menu"
        disabled={disabled}
        onClick={() => setOpen((value) => !value)}
      >
        History
      </button>
      {open && (
        <div className="history-popover" role="menu">
          {sessions.length === 0 ? (
            <p className="muted history-empty">No conversations yet.</p>
          ) : (
            <ul className="history-list">
              {sessions.map((session) => (
                <li key={session.id} className={session.id === activeId ? "history-item active" : "history-item"}>
                  <button
                    type="button"
                    className="history-open"
                    role="menuitem"
                    onClick={() => {
                      onOpen(session.id)
                      setOpen(false)
                    }}
                  >
                    <span className="history-title">{session.title || "Untitled"}</span>
                    <span className="history-time muted">{formatRelativeTime(session.updated_at)}</span>
                  </button>
                  <button
                    type="button"
                    className="history-delete"
                    title="Delete conversation"
                    aria-label={`Delete ${session.title || "conversation"}`}
                    onClick={() => handleDelete(session)}
                  >
                    ×
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}
