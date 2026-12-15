import { whenEnded } from '@/main/bounded'
import { isWaitingOnOutage } from '@/main/downloads/downloadState'
import type { DownloadsStore } from '@/main/downloads/downloadStore'
import type { Timers } from '@shared/desktop'

// How often the files waiting on an outage are tried again, while any waits.
export const OUTAGE_RETRY_MS = 300_000

// How long a wake from sleep is given for the network to come back before files start again.
export const RESUME_SETTLE_MS = 5000

type CreateQueueScheduleProps = {
  // Read on every change: the outage retry is armed while any file waits on an outage.
  store: DownloadsStore
  timers: Timers
  // Aborted as the queue goes: both timers stop, and the store is no longer heard.
  lifetime: AbortSignal
  // The outage retry came due: every file waiting on an outage is requeued.
  onRetry: () => void
  // A wake from sleep has settled: the network has had its moment.
  onAwake: () => void
}

export type QueueSchedule = {
  // Asleep from a suspend until the settle after the wake; nothing starts meanwhile.
  isAsleep: () => boolean
  suspend: () => void
  // Starts the settle; `onAwake` runs once it has passed.
  wake: () => void
}

// The queue's two timers: the outage retry, and the settle after a wake from sleep.
export const createQueueSchedule = ({
  store,
  timers,
  lifetime,
  onRetry,
  onAwake,
}: CreateQueueScheduleProps): QueueSchedule => {
  let retry: unknown = undefined
  let settle: unknown = undefined
  let isAsleep = false

  const clearRetry = (): void => {
    timers.clear(retry)
    retry = undefined
  }

  const clearSettle = (): void => {
    timers.clear(settle)
    settle = undefined
  }

  // Arms the outage retry while any file waits on an outage, and drops it once none does.
  const syncOutageRetry = (): void => {
    if (lifetime.aborted || !store.read().entries.some(isWaitingOnOutage)) {
      clearRetry()
      return
    }
    if (retry !== undefined) return
    retry = timers.set({
      run: () => {
        retry = undefined
        onRetry()
      },
      ms: OUTAGE_RETRY_MS,
    })
  }

  const unsubscribe = store.subscribe(syncOutageRetry)
  whenEnded({
    lifetime,
    run: () => {
      unsubscribe()
      clearRetry()
      clearSettle()
    },
  })

  return {
    isAsleep: () => isAsleep,
    suspend: () => {
      isAsleep = true
      clearSettle()
    },
    wake: () => {
      clearSettle()
      settle = timers.set({
        run: () => {
          settle = undefined
          isAsleep = false
          onAwake()
        },
        ms: RESUME_SETTLE_MS,
      })
    },
  }
}
