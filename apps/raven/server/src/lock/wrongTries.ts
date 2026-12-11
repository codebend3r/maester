type WrongTriesProps = {
  // Wrong tries in a row before trying waits.
  tries: number
  // How long it waits once they are used up.
  waitMs: number
  now?: () => number
}

/**
 * Counts wrong guesses at a secret: `tries` in a row make the next try wait
 * `waitMs`, so a short secret is not quickly run through. A right guess, or
 * the end of a wait, starts the count over.
 */
export class WrongTries {
  private failed = 0
  private waitUntil = 0
  private readonly tries: number
  private readonly waitMs: number
  private readonly now: () => number

  constructor({ tries, waitMs, now = Date.now }: WrongTriesProps) {
    this.tries = tries
    this.waitMs = waitMs
    this.now = now
  }

  get isWaiting(): boolean {
    return this.now() < this.waitUntil
  }

  // When trying may start again, in milliseconds since the epoch; null while it need not wait.
  get pausedUntil(): number | null {
    return this.isWaiting ? this.waitUntil : null
  }

  // The wrong tries left before trying waits; none while it waits.
  get left(): number {
    return this.isWaiting ? 0 : this.tries - this.failed
  }

  // Counts a wrong try; true when it was the last, so trying now waits.
  fail(): boolean {
    this.failed += 1
    if (this.failed < this.tries) return false
    this.failed = 0
    this.waitUntil = this.now() + this.waitMs
    return true
  }

  succeed(): void {
    this.failed = 0
  }
}
