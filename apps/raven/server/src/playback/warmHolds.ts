import { HLS_PREPARED_CAPS, HLS_PREPARED_MS } from '@raven/core'
import type { Clock } from '@/clock'

/**
 * What a warm-up asked, which its claim must ask alike: its key, the account that asked (null for
 * a caller with none), what it asked for as one text, and its media.
 */
export type WarmAsked = { key: string; owner: string | null; ask: string; mediaId: number }

type Hold<T> = WarmAsked & { value: T; cancel: () => void }

type WarmHoldsProps<T> = {
  clock: Clock
  // Ends what nobody claimed: past `HLS_PREPARED_MS`, past a cap, or held again under its key.
  end: (value: T) => void
}

type HoldProps<T> = WarmAsked & { value: T }

type EndOldestProps<T> = { isCounted: (hold: Hold<T>) => boolean; cap: number }

/**
 * What warm-ups started before Play was pressed, each waiting for the player whose first request
 * asks the same. One nobody claims within `HLS_PREPARED_MS` is ended; an account holds
 * `HLS_PREPARED_CAPS.account` at most and the server `HLS_PREPARED_CAPS.server`, one more ending
 * the oldest. HLS sessions and the browser's streams are held alike.
 */
export class WarmHolds<T> {
  // By key, oldest first.
  private readonly holds = new Map<string, Hold<T>>()
  private readonly clock: Clock
  private readonly end: (value: T) => void

  constructor({ clock, end }: WarmHoldsProps<T>) {
    this.clock = clock
    this.end = end
  }

  hold({ value, ...asked }: HoldProps<T>): void {
    this.drop(asked.key)
    const cancel = this.clock.after({ ms: HLS_PREPARED_MS, run: () => this.drop(asked.key) })
    this.holds.set(asked.key, { ...asked, value, cancel })
    // Each cap is counted after the last's have ended, so the server's never ends one too many.
    this.endOldest({
      isCounted: (hold) => hold.owner === asked.owner,
      cap: HLS_PREPARED_CAPS.account,
    })
    this.endOldest({ isCounted: () => true, cap: HLS_PREPARED_CAPS.server })
  }

  // What is held under `key`, when the same account asks the same of the same media, once; null otherwise.
  claim({ key, owner, ask, mediaId }: WarmAsked): T | null {
    const hold = this.holds.get(key)
    if (!hold || hold.owner !== owner || hold.ask !== ask || hold.mediaId !== mediaId) return null
    this.letGo(key)
    return hold.value
  }

  isHeld(value: T): boolean {
    return [...this.holds.values()].some((hold) => hold.value === value)
  }

  // Lets go of `value`'s hold without ending it, for what ends another way.
  release(value: T): void {
    ;[...this.holds.values()]
      .filter((hold) => hold.value === value)
      .forEach((hold) => this.letGo(hold.key))
  }

  // Ends everything still held.
  endAll(): void {
    ;[...this.holds.keys()].forEach((key) => this.drop(key))
  }

  private letGo(key: string): void {
    this.holds.get(key)?.cancel()
    this.holds.delete(key)
  }

  private drop(key: string): void {
    const hold = this.holds.get(key)
    if (!hold) return
    this.letGo(key)
    this.end(hold.value)
  }

  private endOldest({ isCounted, cap }: EndOldestProps<T>): void {
    const counted = [...this.holds.values()].filter(isCounted)
    counted.slice(0, Math.max(0, counted.length - cap)).forEach((hold) => this.drop(hold.key))
  }
}
