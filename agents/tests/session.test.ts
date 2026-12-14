import { describe, expect, it } from "vitest"

import { Semaphore } from "../src/semaphore"
import { TurnState } from "../src/tools"

describe("TurnState", () => {
  it("keeps searches isolated between sessions", () => {
    const a = new TurnState()
    const b = new TurnState()

    a.begin()
    a.rememberAgentSearchSummary(
      JSON.stringify({ count: 1, matches: [{ pool_address: "pool-a", symbol: "AAA" }] }),
    )

    expect(a.getLastSearch()?.matches[0]?.pool_address).toBe("pool-a")

    expect(b.didSearchRun()).toBe(false)
    expect(b.getLastSearch()).toBeNull()
  })

  it("resets the search flag at the start of a turn but keeps the last summary", () => {
    const turn = new TurnState()
    turn.begin()
    turn.rememberAgentSearchSummary(
      JSON.stringify({ count: 1, matches: [{ pool_address: "pool-a", symbol: "AAA" }] }),
    )

    turn.begin()

    expect(turn.didSearchRun()).toBe(false)
    expect(turn.getLastSearch()?.count).toBe(1)
  })

  it("ignores non-search agent replies", () => {
    const turn = new TurnState()
    turn.begin()
    turn.rememberAgentSearchSummary(JSON.stringify({ type: "follow_up", note: "details" }))

    expect(turn.getLastSearch()).toBeNull()
    expect(turn.didSearchRun()).toBe(false)
  })
})

describe("Semaphore", () => {
  it("limits concurrent holders", async () => {
    const sem = new Semaphore(1)
    const releaseFirst = await sem.acquire()

    let secondGranted = false
    const second = sem.acquire().then((release) => {
      secondGranted = true
      return release
    })

    await Promise.resolve()
    expect(secondGranted).toBe(false)

    releaseFirst()
    const releaseSecond = await second
    expect(secondGranted).toBe(true)
    releaseSecond()
  })

  it("rejects waiters on abort", async () => {
    const sem = new Semaphore(1)
    const release = await sem.acquire()
    const controller = new AbortController()

    const waiting = sem.acquire(controller.signal)
    controller.abort()

    await expect(waiting).rejects.toThrow("aborted")
    release()
  })
})
