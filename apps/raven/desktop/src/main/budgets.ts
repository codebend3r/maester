import { whenEnded } from '@/main/bounded'
import { SYNC_RETRY_MS } from '@/main/downloads/sync'
import type { PlayerActivity } from '@/main/player/playerService'
import type { Timers } from '@shared/desktop'

// How long a page with no video, or a pause, lasts before its mark (Ruling 13).
export const BUDGET_WINDOW_MS = 60_000
// How often memory is marked while a video plays.
export const PLAYING_SAMPLE_MS = 10_000
// The spec's budgets, in MB and in percent of one core.
export const BUDGETS = { idleMemoryMb: 300, playingMemoryMb: 700, pausedCpuPercent: 2 } as const

const BUDGET_HOOK = 'RAVEN_DESKTOP_BUDGET_MS'
const SYNC_RETRY_HOOK = 'RAVEN_DESKTOP_SYNC_RETRY_MS'
const HOOK_MIN_MS = 100
const HOOK_MAX_MS = 600_000
const WHOLE_NUMBER = /^\d+$/

// The part of Electron's `ProcessMetric` the budgets read.
export type MetricLike = { memory: { workingSetSize: number }; cpu: { percentCPUUsage: number } }

// Working sets are in KB; 100 percent is one full core.
export const sumMetrics = (
  metrics: readonly MetricLike[],
): { memoryMb: number; cpuPercent: number } => {
  const total = metrics.reduce(
    (sum, { memory, cpu }) => ({
      kb: sum.kb + memory.workingSetSize,
      cpu: sum.cpu + cpu.percentCPUUsage,
    }),
    { kb: 0, cpu: 0 },
  )
  return { memoryMb: Math.round(total.kb / 1024), cpuPercent: Math.round(total.cpu * 10) / 10 }
}

export const BUDGET_STATES = { home: 'home', playing: 'playing', paused: 'paused' } as const

export type BudgetState = (typeof BUDGET_STATES)[keyof typeof BUDGET_STATES]

export const stateOf = (activity: PlayerActivity): BudgetState => {
  if (!activity.isShowing) return BUDGET_STATES.home
  return activity.isPlaying ? BUDGET_STATES.playing : BUDGET_STATES.paused
}

type CreateBudgetsProps = {
  /**
   * Once it ends no timer runs and reports are ignored, since the player can still report while
   * its window closes.
   */
  lifetime: AbortSignal
  metrics: () => readonly MetricLike[]
  timers: Timers
  mark: (line: string) => void
  windowMs: number
  sampleMs: number
}

export type Budgets = { report: (activity: PlayerActivity) => void }

/**
 * Marks memory on a page with no video and while playing, and CPU while paused, restarting its
 * timer only when the state changes.
 */
export const createBudgets = ({
  lifetime,
  metrics,
  timers,
  mark,
  windowMs,
  sampleMs,
}: CreateBudgetsProps): Budgets => {
  let state: BudgetState = BUDGET_STATES.home
  let timer: unknown = null

  const sample = () => {
    timer = timers.set({
      run: () => {
        mark(`raven-memory-playing-mb ${sumMetrics(metrics()).memoryMb}\n`)
        sample()
      },
      ms: sampleMs,
    })
  }

  const start = (next: BudgetState) => {
    switch (next) {
      case BUDGET_STATES.home:
        timer = timers.set({
          run: () => {
            timer = null
            mark(`raven-memory-idle-mb ${sumMetrics(metrics()).memoryMb}\n`)
          },
          ms: windowMs,
        })
        return
      case BUDGET_STATES.playing:
        sample()
        return
      case BUDGET_STATES.paused:
        // Electron's CPU figure covers the time since the previous call, so this one starts it.
        metrics()
        timer = timers.set({
          run: () => {
            timer = null
            mark(`raven-cpu-paused-percent ${sumMetrics(metrics()).cpuPercent}\n`)
          },
          ms: windowMs,
        })
        return
      default: {
        const unreachable: never = next
        return unreachable
      }
    }
  }

  const stop = () => {
    if (timer === null) return
    timers.clear(timer)
    timer = null
  }

  start(state)
  whenEnded({ lifetime, run: stop })

  return {
    report: (activity) => {
      if (lifetime.aborted) return
      const next = stateOf(activity)
      if (next === state) return
      stop()
      state = next
      start(next)
    },
  }
}

type BudgetWindowFromProps = {
  isPackaged: boolean
  env: Readonly<Record<string, string | undefined>>
}

// The test hook's window, read only unpackaged; null leaves the spec's 60 s and 10 s.
export const budgetWindowFrom = ({ isPackaged, env }: BudgetWindowFromProps): number | null => {
  if (isPackaged) return null
  const value = env[BUDGET_HOOK] ?? ''
  if (!WHOLE_NUMBER.test(value)) return null
  const ms = Number(value)
  return ms >= HOOK_MIN_MS && ms <= HOOK_MAX_MS ? ms : null
}

type SyncRetryFromProps = {
  isPackaged: boolean
  env: Readonly<Record<string, string | undefined>>
}

/**
 * The test hook's retry for what the downloads owe their servers, read only unpackaged; null
 * leaves the spec's five minutes. It only shortens them, so a value past them is ignored, and
 * so is one under the budget hook's floor: a retry that fast against a server that cannot be
 * reached would spin, writing a warning each try.
 */
export const syncRetryFrom = ({ isPackaged, env }: SyncRetryFromProps): number | null => {
  if (isPackaged) return null
  const value = env[SYNC_RETRY_HOOK] ?? ''
  if (!WHOLE_NUMBER.test(value)) return null
  const ms = Number(value)
  return ms >= HOOK_MIN_MS && ms <= SYNC_RETRY_MS ? ms : null
}
