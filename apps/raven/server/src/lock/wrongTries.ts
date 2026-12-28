import { type Infer, isNumber, object } from '@raven/core'

// The wrong tries in a row so far, and when trying may start again, in milliseconds since the epoch.
export const isTried = object({ failed: isNumber, waitUntil: isNumber })

export type Tried = Infer<typeof isTried>

export const NOTHING_TRIED: Tried = { failed: 0, waitUntil: 0 }

// Where the count is kept, read afresh for every question, so whoever shares it counts together.
type TriedStore = {
  read: () => Tried
  write: (tried: Tried) => void
}

type WrongTriesProps = {
  // Wrong tries in a row before trying waits.
  tries: number
  // How long it waits once they are used up.
  waitMs: number
  now?: () => number
  // In memory unless given, which a restart forgets.
  store?: TriedStore
}

const inMemory = (): TriedStore => {
  const kept = { tried: NOTHING_TRIED }
  return {
    read: () => kept.tried,
    write: (tried) => {
      kept.tried = tried
    },
  }
}

/**
 * Counts wrong guesses at a secret: `tries` in a row make the next try wait
 * `waitMs`, so a short secret is not quickly run through. A right guess, or
 * the end of a wait, starts the count over.
 */
export class WrongTries {
  private readonly tries: number
  private readonly waitMs: number
  private readonly now: () => number
  private readonly store: TriedStore

  constructor({ tries, waitMs, now = Date.now, store = inMemory() }: WrongTriesProps) {
    this.tries = tries
    this.waitMs = waitMs
    this.now = now
    this.store = store
  }

  get isWaiting(): boolean {
    return this.pausedUntil !== null
  }

  /**
   * When trying may start again, in milliseconds since the epoch; null while it need not wait. A
   * wait longer than any it sets was kept under a clock that has since been put back, and is over.
   */
  get pausedUntil(): number | null {
    const { waitUntil } = this.store.read()
    const waitMs = waitUntil - this.now()
    return waitMs > 0 && waitMs <= this.waitMs ? waitUntil : null
  }

  // The wrong tries left before trying waits; none while it waits.
  get left(): number {
    return this.isWaiting ? 0 : Math.max(0, this.tries - this.store.read().failed)
  }

  // Counts a wrong try; true when it was the last, so trying now waits.
  fail(): boolean {
    const failed = this.store.read().failed + 1
    if (failed < this.tries) {
      this.store.write({ failed, waitUntil: 0 })
      return false
    }
    this.store.write({ failed: 0, waitUntil: this.now() + this.waitMs })
    return true
  }

  succeed(): void {
    if (this.store.read().failed > 0) this.store.write(NOTHING_TRIED)
  }
}
