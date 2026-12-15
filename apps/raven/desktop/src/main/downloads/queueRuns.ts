import { advance } from '@/main/downloads/downloadState'
import type { DownloadsStore } from '@/main/downloads/downloadStore'

/**
 * How far a run has come: started, its room claimed by the space check, or fetching on the
 * account ticket it read. Each holds what its part holds, counted as it is written. From the
 * claim on, what the part still lacks is room another file may not take.
 */
export const RUN_STAGES = {
  starting: 'starting',
  claimed: 'claimed',
  fetching: 'fetching',
} as const

type RunStageName = (typeof RUN_STAGES)[keyof typeof RUN_STAGES]

type RunStage = { stage: RunStageName; bytes: number }

// What moves a run on: each step of its work, as the queue takes it.
export const RUN_STEPS = {
  // The space check passed with `bytes` already on disk.
  claimed: 'claimed',
  // The run read its account ticket, so an end of the sign-in it was read for ends it.
  accessed: 'accessed',
  // The part was measured, as each fetch does before it asks for its `Range`.
  measured: 'measured',
  // A chunk of `bytes` was appended.
  wrote: 'wrote',
  // The part was emptied, for a server that would not resume it.
  truncated: 'truncated',
} as const

type RunStep =
  | { step: typeof RUN_STEPS.claimed; bytes: number }
  | { step: typeof RUN_STEPS.accessed }
  | { step: typeof RUN_STEPS.measured; bytes: number }
  | { step: typeof RUN_STEPS.wrote; bytes: number }
  | { step: typeof RUN_STEPS.truncated }

type AdvanceRunProps = { run: RunStage; step: RunStep }

// A run's stage after one step. A ticket is read only once the room is claimed, so an access is fetching.
export const advanceRun = ({ run, step }: AdvanceRunProps): RunStage => {
  switch (step.step) {
    case RUN_STEPS.claimed:
      return { stage: RUN_STAGES.claimed, bytes: step.bytes }
    case RUN_STEPS.accessed:
      return { ...run, stage: RUN_STAGES.fetching }
    case RUN_STEPS.measured:
      return { ...run, bytes: step.bytes }
    case RUN_STEPS.wrote:
      return { ...run, bytes: run.bytes + step.bytes }
    case RUN_STEPS.truncated:
      return { ...run, bytes: 0 }
    default: {
      const unreachable: never = step
      return unreachable
    }
  }
}

/**
 * A file being fetched: `stop` aborts it, and `done` settles once it has let go of its files.
 * `isRetryAfterOutage` says the outage retry requeued it, so failing again of the outage is no news.
 */
type Run = {
  stop: AbortController
  done: Promise<void>
  size: number
  isRetryAfterOutage: boolean
  progress: RunStage
}

type RunPickProps = { downloadId: string; run: Run }

// Which runs an action picks.
export type RunPick = (input: RunPickProps) => boolean

export const EVERY_RUN: RunPick = () => true

// Picks the one run of `downloadId`.
export const runOf =
  (downloadId: string): RunPick =>
  (candidate) =>
    candidate.downloadId === downloadId

// An AbortError, so `fetchToFile` reads a stopped fetch as aborted rather than unreachable.
const stopping = (): DOMException => new DOMException('The download was stopped', 'AbortError')

type TrackProps = {
  downloadId: string
  size: number
  bytes: number
  isRetryAfterOutage: boolean
  done: Promise<void>
}

type AdvanceProps = { downloadId: string; step: RunStep }

export type QueueRuns = {
  // Starts tracking a run, until `drop` lets it go; its `stop` signal ends its work.
  track: (input: TrackProps) => AbortSignal
  // Moves a run on by one step: the only way a run changes.
  advance: (input: AdvanceProps) => void
  drop: (downloadId: string) => void
  isRunning: (downloadId: string) => boolean
  // What the run of `downloadId` has on disk now, 0 for none.
  bytesOf: (downloadId: string) => number
  // Whether the run of `downloadId` was requeued by the outage retry.
  isAfterOutage: (downloadId: string) => boolean
  count: () => number
  // The ids of the runs `isPicked` picks.
  idsOf: (isPicked: RunPick) => string[]
  // Aborts the picked runs and settles once each has let go of its files.
  stop: (isPicked: RunPick) => Promise<void>
  /**
   * Writes what each picked run's part holds while its file is still downloading, before a
   * pause or a stop: progress is otherwise saved only every `PROGRESS_STEP_BYTES`.
   */
  saveBytes: (isPicked: RunPick) => void
  // The room the runs past their space check still lack, which no other file may count on.
  claimed: () => number
  // Aborts every run, waiting for none.
  abortAll: () => void
}

const lackedBy = ({ size, progress }: Run): number =>
  progress.stage === RUN_STAGES.starting ? 0 : Math.max(size - progress.bytes, 0)

// Whether a run has read its account ticket.
export const hasAccess = ({ run }: RunPickProps): boolean =>
  run.progress.stage === RUN_STAGES.fetching

// The files the queue fetches now, by download id.
export const createQueueRuns = (store: DownloadsStore): QueueRuns => {
  const running = new Map<string, Run>()

  const picked = (isPicked: RunPick): [string, Run][] =>
    [...running].filter(([downloadId, run]) => isPicked({ downloadId, run }))

  return {
    track: ({ downloadId, size, bytes, isRetryAfterOutage, done }) => {
      const stop = new AbortController()
      running.set(downloadId, {
        stop,
        done,
        size,
        isRetryAfterOutage,
        progress: { stage: RUN_STAGES.starting, bytes },
      })
      return stop.signal
    },
    advance: ({ downloadId, step }) => {
      const run = running.get(downloadId)
      if (run === undefined) return
      running.set(downloadId, { ...run, progress: advanceRun({ run: run.progress, step }) })
    },
    drop: (downloadId) => {
      running.delete(downloadId)
    },
    isRunning: (downloadId) => running.has(downloadId),
    bytesOf: (downloadId) => running.get(downloadId)?.progress.bytes ?? 0,
    isAfterOutage: (downloadId) => !!running.get(downloadId)?.isRetryAfterOutage,
    count: () => running.size,
    idsOf: (isPicked) => picked(isPicked).map(([downloadId]) => downloadId),
    stop: async (isPicked) => {
      const stopped = picked(isPicked)
      stopped.forEach(([, run]) => run.stop.abort(stopping()))
      await Promise.all(stopped.map(([, run]) => run.done))
    },
    saveBytes: (isPicked) => {
      const saved = picked(isPicked)
      store.update((state) =>
        saved.reduce(
          (next, [downloadId, run]) =>
            advance({ state: next, downloadId, bytes: run.progress.bytes }),
          state,
        ),
      )
    },
    claimed: () => [...running.values()].reduce((sum, run) => sum + lackedBy(run), 0),
    abortAll: () => {
      running.forEach((run) => run.stop.abort(stopping()))
    },
  }
}
