import {
  Directory,
  type DownloadProgress,
  DownloadTask,
  type DownloadTaskOptions,
  type DownloadTaskState,
  File,
  type NetworkTaskSessionType,
  Paths,
} from 'expo-file-system'

import { byteCountOf } from '@/downloads/byteCount'
import type { DiskFetchProps, DownloadDisk } from '@/downloads/downloadDisk'
import { DOWNLOADS_FOLDER, PART_SUFFIX, inFolder } from '@/downloads/downloadPaths'
import type { AppActivity } from '@/servers/eventSource'

// The two URL sessions a download moves between: the app's own, and iOS's background daemon's.
export const DOWNLOAD_SESSIONS = {
  foreground: 'foreground',
  background: 'background',
} as const satisfies Record<string, NetworkTaskSessionType>

type DownloadSession = (typeof DOWNLOAD_SESSIONS)[keyof typeof DOWNLOAD_SESSIONS]

/**
 * How long a download finished in the background holds iOS's completion handler open, so the
 * queue can start its next file before the system suspends the app again.
 */
const BACKGROUND_GRACE_MS = 15_000

type SessionWantedProps = { hasBackgroundSession: boolean; isForeground: boolean }

// The app's own session while it is in front, or always where there is no other.
const sessionWanted = ({
  hasBackgroundSession,
  isForeground,
}: SessionWantedProps): DownloadSession =>
  hasBackgroundSession && !isForeground
    ? DOWNLOAD_SESSIONS.background
    : DOWNLOAD_SESSIONS.foreground

type TransferProps = Omit<DiskFetchProps, 'path'> & { part: File }

// How a file's bytes come into its `.part`.
type Transfer = (props: TransferProps) => Promise<void>

type LaterProps = { run: () => void; ms: number }

// The app being in front or not, and a timer: what a hand-off transfer watches.
export type HandOffDevice = {
  app: AppActivity
  // Whether the system runs a background session apart from the app: iOS alone.
  hasBackgroundSession: boolean
  later: (props: LaterProps) => void
}

// The state of a task that is fetching, the one a hand-off pauses.
const ACTIVE_TASK = 'active' as const satisfies DownloadTaskState

// How many times a download that failed outright starts over before it gives up.
const RESTARTS = 2

// How a leg of a download ended: whole, paused by a hand-off, or failed outright.
const LEG_ENDS = { done: 'done', paused: 'paused', failed: 'failed' } as const

type LegEnd =
  | { kind: typeof LEG_ENDS.done }
  | { kind: typeof LEG_ENDS.paused }
  | { kind: typeof LEG_ENDS.failed; error: unknown }

type CarriedOnProps = { paused: DownloadTask; session: DownloadSession }

// One leg of a download: its task, the session it runs in, and how it ends.
type Leg = { task: DownloadTask; session: DownloadSession; end: Promise<LegEnd> }

// A task's promise, read as how its leg ends: a null file is a pause.
const endOf = (outcome: Promise<File | null>): Promise<LegEnd> =>
  outcome.then(
    (file): LegEnd => (file === null ? { kind: LEG_ENDS.paused } : { kind: LEG_ENDS.done }),
    (error: unknown): LegEnd => ({ kind: LEG_ENDS.failed, error }),
  )

/**
 * A download task that moves with the app. While the app is in front it runs in the app's own
 * session, since on an iPad Pro the background daemon fetched a film at about 10 KB/s while the
 * app was open. Once the app is put away or the screen locks, it is paused and carried on from
 * the bytes it has in iOS's background session, which keeps going while the app is suspended,
 * and back again when the app returns. A download that cannot carry on (no resume data) starts
 * over in the new session. Force quitting the app cancels its background tasks: iOS's rule.
 */
export const handOffTransferFor =
  ({ app, hasBackgroundSession, later }: HandOffDevice): Transfer =>
  async ({ source, part, signal, onProgress }) => {
    const optionsFor = (session: DownloadSession): DownloadTaskOptions => ({
      headers: source.headers,
      sessionType: session,
      deferBackgroundSessionCompletion: session === DOWNLOAD_SESSIONS.background,
      ...(signal === null ? {} : { signal }),
      ...(onProgress === null
        ? {}
        : {
            onProgress: ({ bytesWritten, totalBytes }: DownloadProgress) =>
              onProgress({
                bytes: byteCountOf(bytesWritten) ?? 0,
                total: byteCountOf(totalBytes) ?? -1,
              }),
          }),
    })
    const sessionNow = (): DownloadSession =>
      sessionWanted({ hasBackgroundSession, isForeground: app.isForeground() })

    const fresh = (session: DownloadSession): Leg => {
      const task = File.createDownloadTask(source.uri, part, optionsFor(session))
      return { task, session, end: endOf(task.downloadAsync()) }
    }

    // The paused leg carried on in `session` from its resume data, or started over without any.
    const carriedOn = ({ paused, session }: CarriedOnProps): Leg => {
      const saved = paused.savable()
      if (saved.resumeData === undefined) return fresh(session)
      const task = DownloadTask.fromSavable(saved, optionsFor(session))
      return { task, session, end: endOf(task.resumeAsync()) }
    }

    // The leg running now, which a hand-off replaces.
    let current = fresh(sessionNow())
    const stopWatching = app.watch((isForeground) => {
      const isWhereWanted =
        current.session === sessionWanted({ hasBackgroundSession, isForeground })
      if (isWhereWanted || current.task.state !== ACTIVE_TASK) return
      current.task.pause()
    })

    const isCancelled = (): boolean => signal?.aborted ?? false

    /**
     * Waits the leg out: done, it is the last; paused by a hand-off, the next carries on in the
     * session the app wants now; failed (a connection the system cut as it suspended the app),
     * it starts over, up to `RESTARTS` times.
     */
    const settle = async (restarts: number): Promise<Leg> => {
      const leg = current
      const end = await leg.end
      if (end.kind === LEG_ENDS.done) return leg
      if (isCancelled()) {
        throw end.kind === LEG_ENDS.failed ? end.error : new Error('The download was cancelled.')
      }
      if (end.kind === LEG_ENDS.paused) {
        current = carriedOn({ paused: leg.task, session: sessionNow() })
        return settle(restarts)
      }
      if (restarts >= RESTARTS) throw end.error
      current = fresh(sessionNow())
      return settle(restarts + 1)
    }

    try {
      const done = await settle(0)
      if (done.session === DOWNLOAD_SESSIONS.background) {
        later({
          run: () => done.task.acknowledgeBackgroundCompletionAsync().catch(() => undefined),
          ms: BACKGROUND_GRACE_MS,
        })
      }
    } finally {
      stopWatching()
    }
  }

const fileOf = (path: string): File => new File(Paths.document, path)

const folderAt = (path: string): Directory => new Directory(Paths.document, path)

// Deletes a file or folder that may not be there.
const deleteIfThere = (entry: File | Directory): void => {
  if (entry.exists) entry.delete()
}

// The folders directly inside `folder`, by their paths under the documents.
const subfoldersOf = (folder: string): string[] => {
  const directory = folderAt(folder)
  if (!directory.exists) return []
  return directory
    .list()
    .flatMap((child) =>
      child instanceof Directory ? [inFolder({ folder, file: child.name })] : [],
    )
}

type DeviceDiskForProps = { transfer: Transfer }

/**
 * The downloads' disk, through `expo-file-system`'s `File` and `Directory` (its current API, not
 * `expo-file-system/legacy`). A file comes in as a `.part` beside its place and is moved there
 * only once it is whole, so a cut download never passes for a finished one; on failure or a
 * cancel the part is deleted. Every size is read through `byteCountOf`, since iOS hands one over
 * as a BigInt.
 */
export const deviceDiskFor = ({ transfer }: DeviceDiskForProps): DownloadDisk => ({
  fetch: async ({ source, path, signal, onProgress }) => {
    const file = fileOf(path)
    const part = fileOf(`${path}${PART_SUFFIX}`)
    file.parentDirectory.create({ intermediates: true, idempotent: true })
    try {
      deleteIfThere(part)
      await transfer({ source, part, signal, onProgress })
      deleteIfThere(file)
      part.moveSync(file)
      return byteCountOf(fileOf(path).size) ?? 0
    } catch (error) {
      deleteIfThere(part)
      throw error
    }
  },
  uriOf: (path) => fileOf(path).uri,
  exists: (path) => fileOf(path).exists,
  folders: () => subfoldersOf(DOWNLOADS_FOLDER).flatMap(subfoldersOf),
  remove: async (folder) => deleteIfThere(folderAt(folder)),
  removeAll: async () => deleteIfThere(folderAt(DOWNLOADS_FOLDER)),
  freeBytes: () => {
    try {
      return byteCountOf(Paths.availableDiskSpace)
    } catch {
      return null
    }
  },
})
