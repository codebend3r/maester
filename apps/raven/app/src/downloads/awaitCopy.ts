import { DEVICE_DOWNLOAD_STATES } from '@raven/core'
import { type AppActivity, DOWNLOAD_SOURCES, SIGNAL_EVENTS } from '@raven/native/headless'

import { DOWNLOAD_COPY } from '@/downloads/copy'
import { DOWNLOAD_STATES, type SettledStatus, failedWith } from '@/downloads/downloadEntries'
import { type DownloadDevice, type RunProps, fetchBytes } from '@/downloads/runContext'

// How often a video the server is still copying is asked about again.
const PREPARE_POLL_MS = 2000

// How a fetch handed to the system while the app is away ended: settled, called off by the app's return, or cut.
const HOLD_ENDS = { settled: 'settled', cameBack: 'cameBack', cut: 'cut' } as const

type HoldEnd =
  | { kind: typeof HOLD_ENDS.settled; status: SettledStatus }
  | { kind: typeof HOLD_ENDS.cameBack }
  | { kind: typeof HOLD_ENDS.cut }

const CAME_BACK: HoldEnd = { kind: HOLD_ENDS.cameBack }

const CUT: HoldEnd = { kind: HOLD_ENDS.cut }

type HoldProps = RunProps & { activity: AppActivity }

/**
 * Hands a copy still being made to the system's background download, since an app iOS has
 * suspended cannot ask again: the server holds the request and sends the copy once it is whole.
 * An app that comes back before any bytes calls it off and goes on asking how far the copy is,
 * for its row to say; one that comes back later finds it downloading.
 */
const holdForCopy = async ({ entry, context, activity }: HoldProps): Promise<HoldEnd> => {
  const { server, signal } = context
  const ask = { kind: DOWNLOAD_SOURCES.copy, mediaId: entry.mediaId, shouldWait: true }
  const outcome = await server.source(ask)
  if (!outcome.ok) return CUT
  // Let go of while it asked, the next look at the entry ends it.
  if (signal.aborted || activity.isForeground()) return CAME_BACK
  const controller = new AbortController()
  const callOff = () => controller.abort()
  let hasBytes = false
  signal.addEventListener(SIGNAL_EVENTS.abort, callOff)
  const stopWatching = activity.watch((isForeground) => {
    if (isForeground && !hasBytes) callOff()
  })
  try {
    const bytes = await fetchBytes({
      entry,
      context,
      ask,
      source: outcome.source,
      signal: controller.signal,
      onBytes: () => {
        if (hasBytes) return
        hasBytes = true
        context.update({ status: { state: DOWNLOAD_STATES.downloading } })
      },
    })
    return { kind: HOLD_ENDS.settled, status: { state: DOWNLOAD_STATES.done, bytes } }
  } catch {
    if (signal.aborted) {
      return { kind: HOLD_ENDS.settled, status: failedWith(DOWNLOAD_COPY.failed) }
    }
    return controller.signal.aborted ? CAME_BACK : CUT
  } finally {
    stopWatching()
    signal.removeEventListener(SIGNAL_EVENTS.abort, callOff)
  }
}

type PauseProps = Pick<DownloadDevice, 'activity' | 'wait'>

// Waits out the time between two asks, or only until the app is put away, while it still runs.
const pauseBetweenAsks = ({ activity, wait }: PauseProps): Promise<void> => {
  if (activity === null || !activity.isForeground()) return wait(PREPARE_POLL_MS)
  return new Promise((resolve) => {
    const stopWatching = activity.watch((isForeground) => {
      if (!isForeground) end()
    })
    const end = () => {
      stopWatching()
      resolve()
    }
    wait(PREPARE_POLL_MS).then(end, end)
  })
}

/**
 * How many asks in a row may go unanswered before a copy fails as unreachable: about a minute,
 * since the first asks after the app comes back from the background or the screen wakes often
 * find the connection the system cut, while the server kept converting.
 */
const PREPARE_MISSES = 30

type AskForCopyProps = RunProps & {
  // How many asks in a row have gone unanswered so far.
  misses: number
  // Whether the copy may be handed to the system while the app is away: not once that was cut.
  canHold: boolean
}

// What changes from one ask to the next.
type NextAsk = Pick<AskForCopyProps, 'misses' | 'canHold'>

// One ask for the copy, then the next until it is made, failed or handed over: see `awaitCopy`.
const askForCopy = async ({
  entry,
  context,
  misses,
  canHold,
}: AskForCopyProps): Promise<SettledStatus | null> => {
  const { activity } = context.device
  const askAgain = async (next: NextAsk) => {
    await pauseBetweenAsks(context.device)
    return askForCopy({ entry, context, ...next })
  }
  const afterHold = (end: HoldEnd): Promise<SettledStatus | null> | SettledStatus => {
    switch (end.kind) {
      case HOLD_ENDS.settled:
        return end.status
      case HOLD_ENDS.cameBack:
        return askForCopy({ entry, context, misses: 0, canHold: true })
      case HOLD_ENDS.cut:
        return askAgain({ misses: 0, canHold: false })
      default: {
        const unknown: never = end
        return unknown
      }
    }
  }
  const answer = await context.server.prepare(entry.mediaId).catch(() => null)
  if (context.current() === null) return failedWith(DOWNLOAD_COPY.failed)
  if (answer === null) {
    if (misses + 1 >= PREPARE_MISSES) return failedWith(DOWNLOAD_COPY.unreachable)
    return askAgain({ misses: misses + 1, canHold })
  }
  switch (answer.state) {
    case DEVICE_DOWNLOAD_STATES.ready:
      return null
    case DEVICE_DOWNLOAD_STATES.failed:
      return failedWith(answer.message)
    case DEVICE_DOWNLOAD_STATES.preparing:
      context.update({ status: { state: DOWNLOAD_STATES.preparing, progress: answer.progress } })
      if (!canHold || activity === null || activity.isForeground()) {
        return askAgain({ misses: 0, canHold })
      }
      return afterHold(await holdForCopy({ entry, context, activity }))
    default: {
      const unknown: never = answer
      return unknown
    }
  }
}

/**
 * Waits for the server's MP4 copy, saying how far along it is; null once it is ready to fetch,
 * or how the download ended when the copy came in while the app was away.
 */
export const awaitCopy = (run: RunProps): Promise<SettledStatus | null> =>
  askForCopy({ ...run, misses: 0, canHold: true })
