import type { Timers } from '@/timers'

type PendingTimer = { run: () => void; ms: number }

/**
 * Timers that run only when a test fires them: `pending` holds what is set and not cleared, and
 * `delays` every delay ever asked for, in order.
 */
export const fakeTimers = () => {
  const pending = new Map<number, PendingTimer>()
  const delays: number[] = []
  const counter = { next: 1 }
  const timers: Timers = {
    set: ({ run, ms }) => {
      const handle = counter.next
      counter.next += 1
      pending.set(handle, { run, ms })
      delays.push(ms)
      return handle
    },
    clear: (handle) => {
      if (typeof handle === 'number') pending.delete(handle)
    },
  }
  const fire = () => {
    const due = [...pending.values()]
    pending.clear()
    due.forEach((timer) => timer.run())
  }
  return { timers, fire, pending, delays }
}
