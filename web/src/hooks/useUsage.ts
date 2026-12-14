import { useEffect, useState } from "react"

import { apiFetch } from "../api/client"

export interface UsageStatus {
  date: string
  messages: number
  searches: number
  limits: { messages: number; searches: number }
}

export function useUsage(): UsageStatus | null {
  const [usage, setUsage] = useState<UsageStatus | null>(null)

  useEffect(() => {
    let cancelled = false
    apiFetch<UsageStatus>("/api/usage")
      .then((next) => {
        if (!cancelled) setUsage(next)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [])

  return usage
}
