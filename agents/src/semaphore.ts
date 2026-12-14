export class Semaphore {
  private available: number
  private readonly waiters: Array<() => void> = []

  constructor(capacity: number) {
    this.available = Math.max(1, capacity)
  }

  async acquire(signal?: AbortSignal): Promise<() => void> {
    if (signal?.aborted) throw new Error("aborted")

    if (this.available > 0) {
      this.available -= 1
      return () => this.release()
    }

    await new Promise<void>((resolve, reject) => {
      const grant = () => {
        signal?.removeEventListener("abort", onAbort)
        resolve()
      }
      const onAbort = () => {
        const index = this.waiters.indexOf(grant)
        if (index !== -1) this.waiters.splice(index, 1)
        reject(new Error("aborted"))
      }
      signal?.addEventListener("abort", onAbort, { once: true })
      this.waiters.push(grant)
    })
    return () => this.release()
  }

  private release(): void {
    const next = this.waiters.shift()
    if (next) {
      next()
      return
    }
    this.available += 1
  }
}
