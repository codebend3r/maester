import {
  DOWNLOAD_STATUS_KINDS,
  bytesOf,
  FAIL_REASONS,
  isUnderWay,
  PAUSE_REASONS,
} from '@raven/core'
import { unlessStopped, whenEnded } from '@/main/bounded'
import { SERVER_NAME } from '@/main/desktopConfig'
import {
  advance,
  entryById,
  finish,
  isAfterOutage,
  isRelocked,
  isWaitingOnOutage,
  pause,
  pauseEverything,
  remove,
  removeAll,
  resume,
  setSidecars,
  start,
  type DownloadEntry,
} from '@/main/downloads/downloadState'
import type { DownloadsStore } from '@/main/downloads/downloadStore'
import {
  FETCH_REASONS,
  fetchToFile,
  type FetchOutcome,
  type PartFile,
  type StreamFetch,
} from '@/main/downloads/fetchFile'
import { fileUrlFor, type Access, type MediaAccess } from '@/main/downloads/mediaAccess'
import { createQueueFailures } from '@/main/downloads/queueFailures'
import {
  createQueueRuns,
  EVERY_RUN,
  hasAccess,
  RUN_STEPS,
  type RunPick,
  runOf,
} from '@/main/downloads/queueRuns'
import { createQueueSchedule } from '@/main/downloads/queueSchedule'
import type { ServerInUse } from '@/main/servers/activeServer'
import {
  downloadsDirFor,
  entryDirFor,
  fits,
  partPathFor,
  readSpace,
  mediaPathFor,
  type SpaceFs,
} from '@/main/downloads/space'
import { createSidecarDownload } from '@/main/downloads/sidecarDownload'
import { removeFolder, sweepDownloads } from '@/main/downloads/sweep'
import { errorText } from '@shared/desktop'
import { loggable, type ServerCalls } from '@/main/servers/serverCalls'
import type { Timers } from '@shared/desktop'

export const DOWNLOAD_CONCURRENCY = 2

type RenameProps = { from: string; to: string }

type WriteFileProps = { path: string; text: string }

// The parts of `node:fs/promises` the queue uses; main passes a recursive `mkdir` and a forced, recursive `rm`.
export type QueueFs = {
  mkdir: (path: string) => Promise<void>
  rename: (input: RenameProps) => Promise<void>
  rm: (path: string) => Promise<void>
  readdir: (path: string) => Promise<string[]>
  openPart: (path: string) => Promise<PartFile>
  writeFile: (input: WriteFileProps) => Promise<void>
  // A file's size, 0 when there is no such file.
  size: (path: string) => Promise<number>
}

export type DownloadQueueDeps = {
  store: DownloadsStore
  // The server in use, whose downloads are fetched; another server's wait until it is in use.
  server: Pick<ServerInUse, 'isInUse'>
  access: MediaAccess
  // A bare fetch with no cookie, `redirect: 'error'`: the ticket in the URL is the file's only key.
  fetch: StreamFetch
  calls: Pick<ServerCalls, 'call'>
  fs: QueueFs
  space: SpaceFs
  userData: string
  timers: Timers
  now: () => number
  warn: (message: string) => void
  onFinished: (entry: DownloadEntry) => void
  onFailed: (entry: DownloadEntry) => void
  // The downloads `remove` and `removeAll` dropped.
  onRemoved: (entries: readonly DownloadEntry[]) => void
  // A wake from sleep has settled: the network has had its moment.
  onAwake: () => void
  // Aborted as the service goes: every fetch stops, the entries stay as they are, and nothing starts.
  lifetime: AbortSignal
}

type ById = { downloadId: string }

type SweepProps = { wasSetAside: boolean }

export type DownloadQueue = {
  // Starts queued files, and files a last run left downloading, up to `DOWNLOAD_CONCURRENCY`.
  kick: () => void
  pause: (input: ById) => Promise<void>
  // Requeues the file; a file paused by a relock requeues every file the relock paused.
  resume: (input: ById) => void
  retry: (input: ById) => void
  // Requeues every file waiting on an outage and starts what can start: at launch, after the sweep.
  retryOutages: () => void
  // The computer is going to sleep: every fetch stops, its file left downloading, and none starts.
  onSuspend: () => void
  // The computer woke: files start again once `RESUME_SETTLE_MS` has passed.
  onResume: () => void
  pauseAll: () => Promise<void>
  resumeAll: () => void
  // Aborts the file, drops it and removes its folder.
  remove: (input: ById) => Promise<void>
  // Aborts every file, drops them all and removes the whole downloads folder.
  removeAll: () => Promise<void>
  // At launch: `sweepDownloads`, holding any kick until it is done. Never rejects.
  sweep: (input: SweepProps) => Promise<void>
  // The page's sign-in ended in main: its files fetched with an account ticket fail.
  accessEnded: () => void
  /**
   * The page switched servers: the last one's files stop where they are, still downloading or
   * queued, and go on once it is in use again; the new one's start.
   */
  serverSwitched: () => Promise<void>
}

// What one file's run needs at every step; what it has done is the run's own, moved on by `runs.advance`.
type Job = { entry: DownloadEntry; signal: AbortSignal }

type Failure = Extract<FetchOutcome, { ok: false }>

type IsResumableCutProps = { outcome: Failure; from: number }

/**
 * A response the server cut once the fetch had written past `from`, as it ends one whose account
 * lost access: a new ticket resumes it at once. One cut with nothing new is an outage.
 */
const isResumableCut = ({ outcome, from }: IsResumableCutProps): boolean =>
  outcome.reason === FETCH_REASONS.cut && outcome.bytes > from

// A refusal a fetch reads a new access for once before it counts.
const isRetriedRefusal = ({ reason }: Failure): boolean =>
  reason === FETCH_REASONS.unauthorized || reason === FETCH_REASONS.locked

type FetchedOnce = { outcome: FetchOutcome; from: number }

/**
 * Fetches the queued files two at a time into `downloads/<serverId>/<mediaId>`, in the
 * state's order. Every step of a run checks whether it was stopped: a pause, a removal or
 * the app's quit has already set the entry as it should stay, so the run lets go and
 * changes nothing. A `.part` is removed only with its folder, never by a failure.
 */
export const createDownloadQueue = (deps: DownloadQueueDeps): DownloadQueue => {
  const { store, fs, userData, timers } = deps
  const { lifetime } = deps
  const runs = createQueueRuns(store)
  // The launch sweep while it runs: a kick meanwhile waits, so the sweep never takes a new file's folder.
  let sweeping: Promise<void> | null = null
  // How many times the sign-in has ended, so a ticket read across an end is not used.
  let accessEnds = 0

  const schedule = createQueueSchedule({
    store,
    timers,
    lifetime,
    onRetry: () => retryOutages(),
    onAwake: () => {
      // A wake may come on another network, so the origin is picked again.
      deps.access.forget()
      retryOutages()
      deps.onAwake()
    },
  })

  const failures = createQueueFailures({
    store,
    runs,
    forgetOrigin: () => deps.access.forget(),
    onFailed: deps.onFailed,
    warn: deps.warn,
  })

  const partsOf = (entry: DownloadEntry) => ({
    userData,
    serverId: entry.serverId,
    mediaId: entry.mediaId,
    container: entry.container,
  })

  // A new access, or null once the file has been failed or paused for why there is none.
  const accessOf = async (job: Job): Promise<Access | null> => {
    const { entry, signal } = job
    const ends = accessEnds
    const outcome = await unlessStopped({
      task: deps.access.accessFor({ mediaId: entry.mediaId, signal }),
      signal,
    })
    if (outcome === null || signal.aborted) return null
    if (!outcome.ok) {
      failures.settleAccess({ entry, refusal: outcome })
      return null
    }
    // The sign-in this ticket was read for has ended since: the file waits for the next one.
    if (accessEnds !== ends) {
      failures.failSignedOut([entry.downloadId])
      return null
    }
    runs.advance({ downloadId: entry.downloadId, step: { step: RUN_STEPS.accessed } })
    return outcome.access
  }

  type FetchOnceProps = { job: Job; access: Access }

  const fetchOnce = async ({ job, access }: FetchOnceProps): Promise<FetchedOnce> => {
    const { entry, signal } = job
    const { downloadId } = entry
    // What the part held when the fetch last asked: its `Range`, so a cut can tell it made progress.
    const asked = { bytes: runs.bytesOf(downloadId) }
    /**
     * `bytes` is advisory, for the views, so it may be stored mid-stream: every resume reads
     * `part.size()` for its `Range` and corrects it.
     */
    const onDisk = (bytes: number): void =>
      store.update((state) => advance({ state, downloadId, bytes }))
    const part = await fs.openPart(partPathFor(partsOf(entry)))
    const outcome = await fetchToFile({
      fetch: deps.fetch,
      url: fileUrlFor({ access, mediaId: entry.mediaId }),
      /**
       * The run counts every byte as it lands; a resumed row shows the bytes already on disk at
       * once, not from the first progress step.
       */
      part: {
        ...part,
        size: async () => {
          const bytes = await part.size()
          runs.advance({ downloadId, step: { step: RUN_STEPS.measured, bytes } })
          asked.bytes = bytes
          onDisk(bytes)
          return bytes
        },
        append: async (chunk) => {
          await part.append(chunk)
          runs.advance({ downloadId, step: { step: RUN_STEPS.wrote, bytes: chunk.length } })
        },
        truncate: async () => {
          await part.truncate()
          runs.advance({ downloadId, step: { step: RUN_STEPS.truncated } })
        },
      },
      expectedSize: entry.size,
      signal,
      timers,
      now: deps.now,
      onProgress: onDisk,
    })
    return { outcome, from: asked.bytes }
  }

  type FetchVideoProps = { job: Job; access: Access; hasRetried: boolean }

  /**
   * Fetches the video into its `.part` and answers whether it is whole; false once the file has
   * been failed, paused or stopped. A 401 or 423 reads a new access once before it counts, and a
   * response cut after progress reads one more at once.
   */
  const fetchVideo = async ({ job, access, hasRetried }: FetchVideoProps): Promise<boolean> => {
    const { entry, signal } = job
    const { outcome, from } = await fetchOnce({ job, access })
    if (signal.aborted) return false
    if (outcome.ok) return true
    // The part is closed now, so the bytes it holds can be kept.
    store.update((state) => advance({ state, downloadId: entry.downloadId, bytes: outcome.bytes }))
    const isRetry = isRetriedRefusal(outcome) && !hasRetried
    if (!isRetry && !isResumableCut({ outcome, from })) {
      failures.settleFetch({ entry, outcome })
      return false
    }
    const next = await accessOf(job)
    if (next === null) return false
    // A cut keeps the retry it had, so cuts between 401s never hide a refusal.
    return fetchVideo({ job, access: next, hasRetried: hasRetried || isRetry })
  }

  const sidecarsFor = createSidecarDownload({
    calls: deps.calls,
    fetch: deps.fetch,
    fs,
    userData,
    timers,
    warn: (message) => deps.warn(message),
  })

  const announceReady = (downloadId: string): void => {
    const ready = entryById({ state: store.read(), downloadId })
    if (ready !== null) deps.onFinished(ready)
  }

  /**
   * Claims the room a file still lacks, true once claimed. A resumed or retried file needs only
   * what its part lacks, whatever its status says. Checked and claimed in one turn, so two runs
   * never both count on the same room.
   */
  const claimRoom = async ({ entry, signal }: Job): Promise<boolean> => {
    const [{ free }, onDisk] = await Promise.all([
      readSpace({ fs: deps.space, dir: downloadsDirFor({ userData }) }),
      fs.size(partPathFor(partsOf(entry))),
    ])
    if (signal.aborted) return false
    if (!fits({ bytes: entry.size - onDisk, free: free - runs.claimed() })) {
      failures.failForSpace(entry)
      return false
    }
    runs.advance({
      downloadId: entry.downloadId,
      step: { step: RUN_STEPS.claimed, bytes: onDisk },
    })
    return true
  }

  // One file, from the space check to `ready`.
  const work = async (job: Job): Promise<void> => {
    const { entry, signal } = job
    const { downloadId } = entry
    // Only the server in use is fetched from: another's file waits for it, as it stands.
    if (!deps.server.isInUse(entry.serverId)) return
    const parts = partsOf(entry)
    // A crash between the rename and the next save leaves the video whole and the file not ready.
    const whole = await fs.size(mediaPathFor(parts))
    if (signal.aborted) return
    if (whole === entry.size) {
      store.update((state) => finish({ state, downloadId }))
      announceReady(downloadId)
      return
    }
    if (!(await claimRoom(job))) return
    const access = await accessOf(job)
    if (access === null) return
    store.update((state) => start({ state, downloadId }))
    // A pause or a failure that came while the ticket was read stands, and this run lets go.
    const started = entryById({ state: store.read(), downloadId })
    if (started === null || started.status.kind !== DOWNLOAD_STATUS_KINDS.downloading) return
    await fs.mkdir(entryDirFor(parts))
    if (signal.aborted) return
    /**
     * The server checks an account ticket when each request starts and keeps it five minutes, so
     * the subtitles go first, on the run's fresh ticket, before a long video outlives it.
     */
    const sidecars = await sidecarsFor({ job, access })
    if (signal.aborted) return
    if (!(await fetchVideo({ job, access, hasRetried: false })) || signal.aborted) return
    await fs.rename({ from: partPathFor(parts), to: mediaPathFor(parts) })
    // The video is in place, so the file is ready whatever was asked of it meanwhile.
    store.update((state) =>
      finish({ state: setSidecars({ state, downloadId, sidecars }), downloadId }),
    )
    announceReady(downloadId)
  }

  const warnStopped = (error: unknown): void => {
    deps.warn(`Raven's downloads stopped short: ${loggable(errorText(error))}`)
  }

  const begin = (entry: DownloadEntry): void => {
    const { downloadId } = entry
    const settled = Promise.withResolvers<void>()
    const signal = runs.track({
      downloadId,
      size: entry.size,
      bytes: bytesOf(entry),
      isRetryAfterOutage: isAfterOutage(entry),
      done: settled.promise,
    })
    work({ entry, signal })
      .catch((error: unknown) => {
        if (signal.aborted) return
        failures.failEntry({
          entry,
          failure: { reason: FAIL_REASONS.other, message: errorText(error) },
        })
        deps.warn(`Raven could not download ${loggable(entry.label)}`)
      })
      .finally(() => {
        runs.drop(downloadId)
        settled.resolve()
        kick()
      })
      .catch(warnStopped)
  }

  const kick = (): void => {
    if (lifetime.aborted || schedule.isAsleep()) return
    if (sweeping !== null) {
      sweeping.then(kick).catch(warnStopped)
      return
    }
    const slots = DOWNLOAD_CONCURRENCY - runs.count()
    if (slots <= 0) return
    const isIdle = (entry: DownloadEntry): boolean =>
      deps.server.isInUse(entry.serverId) && !runs.isRunning(entry.downloadId)
    const { entries } = store.read()
    // A file left downloading by the last run goes first: it was under way.
    const resumed = entries.filter(
      (entry) => entry.status.kind === DOWNLOAD_STATUS_KINDS.downloading && isIdle(entry),
    )
    const queued = entries.filter(
      (entry) => entry.status.kind === DOWNLOAD_STATUS_KINDS.queued && isIdle(entry),
    )
    ;[...resumed, ...queued].slice(0, slots).forEach(begin)
  }

  const pauseOne: DownloadQueue['pause'] = async ({ downloadId }) => {
    runs.saveBytes(runOf(downloadId))
    store.update((state) => pause({ state, downloadId, reason: PAUSE_REASONS.viewer }))
    await runs.stop(runOf(downloadId))
    kick()
  }

  type ResumeEachProps = { downloadIds: readonly string[]; isRetryAfterOutage: boolean }

  const resumeEach = ({ downloadIds, isRetryAfterOutage }: ResumeEachProps): void => {
    store.update((state) =>
      downloadIds.reduce(
        (next, downloadId) => resume({ state: next, downloadId, isRetryAfterOutage }),
        state,
      ),
    )
    kick()
  }

  type EntryPick = (entry: DownloadEntry) => boolean

  const idsOf = (isPicked: EntryPick): string[] =>
    store
      .read()
      .entries.filter(isPicked)
      .map(({ downloadId }) => downloadId)

  const retryOutages: DownloadQueue['retryOutages'] = () => {
    if (lifetime.aborted) return
    resumeEach({ downloadIds: idsOf(isWaitingOnOutage), isRetryAfterOutage: true })
  }

  // One unlock lifts the lock for every file, so one Resume takes them all.
  const resumeOne: DownloadQueue['resume'] = ({ downloadId }) => {
    const entry = entryById({ state: store.read(), downloadId })
    if (entry === null) return
    const downloadIds = isRelocked(entry) ? idsOf(isRelocked) : [downloadId]
    resumeEach({ downloadIds, isRetryAfterOutage: false })
  }

  type RemovingProps = { path: string; what: string }

  const removing = ({ path, what }: RemovingProps): Promise<void> =>
    removeFolder({ fs, warn: deps.warn, path, what })

  const removeOne: DownloadQueue['remove'] = async ({ downloadId }) => {
    const entry = entryById({ state: store.read(), downloadId })
    if (entry === null) return
    store.update((state) => remove({ state, downloadId }))
    deps.onRemoved([entry])
    await runs.stop(runOf(downloadId))
    await removing({
      path: entryDirFor(partsOf(entry)),
      what: `the files of ${loggable(entry.label)}`,
    })
    kick()
  }

  const removeEverything: DownloadQueue['removeAll'] = async () => {
    const dropped = store.read().entries
    store.update(removeAll)
    if (dropped.length > 0) deps.onRemoved(dropped)
    await runs.stop(EVERY_RUN)
    await removing({ path: downloadsDirFor({ userData }), what: 'its downloads' })
  }

  const accessEnded: DownloadQueue['accessEnded'] = () => {
    if (lifetime.aborted) return
    accessEnds += 1
    const ended = runs.idsOf((picked) => {
      const entry = entryById({ state: store.read(), downloadId: picked.downloadId })
      return hasAccess(picked) && entry !== null && isUnderWay(entry)
    })
    if (ended.length === 0) return
    failures.failSignedOut(ended)
    deps.warn(`Raven stopped downloading from ${SERVER_NAME}: its sign-in ended`)
  }

  const serverSwitched: DownloadQueue['serverSwitched'] = async () => {
    if (lifetime.aborted) return
    const elsewhere: RunPick = ({ downloadId }) => {
      const entry = entryById({ state: store.read(), downloadId })
      return entry === null || !deps.server.isInUse(entry.serverId)
    }
    deps.access.forget()
    runs.saveBytes(elsewhere)
    await runs.stop(elsewhere)
    kick()
  }

  // The entries stay as they are for the next launch, each with the bytes its run had written.
  whenEnded({
    lifetime,
    run: () => {
      runs.saveBytes(EVERY_RUN)
      runs.abortAll()
    },
  })

  return {
    kick,
    serverSwitched,
    pause: pauseOne,
    resume: resumeOne,
    retry: ({ downloadId }) => resumeEach({ downloadIds: [downloadId], isRetryAfterOutage: false }),
    retryOutages,
    onSuspend: () => {
      if (lifetime.aborted) return
      schedule.suspend()
      runs.saveBytes(EVERY_RUN)
      runs.stop(EVERY_RUN).catch(() => undefined)
    },
    onResume: () => {
      if (!lifetime.aborted) schedule.wake()
    },
    pauseAll: async () => {
      runs.saveBytes(EVERY_RUN)
      store.update(pauseEverything)
      await runs.stop(EVERY_RUN)
    },
    resumeAll: () =>
      resumeEach({
        downloadIds: idsOf((entry) => entry.status.kind === DOWNLOAD_STATUS_KINDS.paused),
        isRetryAfterOutage: false,
      }),
    remove: removeOne,
    removeAll: removeEverything,
    accessEnded,
    sweep: ({ wasSetAside }) => {
      const swept = sweepDownloads({ store, fs, userData, warn: deps.warn, wasSetAside }).finally(
        () => {
          sweeping = null
        },
      )
      sweeping = swept
      return swept
    },
  }
}
