import { SHOWN_STATUSES, type ShownStatus } from '@raven/core'
import type { ArrProgress, QueueEntry } from '@/requests/arrClient'

// A queue entry's `status` while the download client is fetching it, and once it has.
const CLIENT_STATES = { downloading: 'downloading', completed: 'completed' } as const

// The arr's `trackedDownloadState`s once the download is whole and it is moving the file into the library.
const IMPORT_STATES: ReadonlySet<string> = new Set(['importPending', 'importing', 'imported'])

const isImporting = (entry: QueueEntry): boolean =>
  entry.status === CLIENT_STATES.completed || IMPORT_STATES.has(entry.trackedDownloadState ?? '')

const isDownloading = (entry: QueueEntry): boolean => entry.status === CLIENT_STATES.downloading

type StatusOfProps = {
  progress: ArrProgress
  // Whether the search the request started is still queued or running.
  isSearching: boolean
}

/**
 * Where a request stands: a download importing or whole is `downloaded`, one
 * being fetched `downloading`, any other in the queue `willDownload`; with
 * none queued, a file the arr holds is `downloaded`, a title not out yet
 * `awaitingRelease` (a search for it finds nothing, so it waits rather than
 * searches), a search still running `searching`, and anything else
 * `notDownloadable`.
 */
export const statusOf = ({ progress, isSearching }: StatusOfProps): ShownStatus => {
  const { queue, hasFile, isAwaitingRelease } = progress
  if (queue.some(isImporting)) return SHOWN_STATUSES.downloaded
  if (queue.some(isDownloading)) return SHOWN_STATUSES.downloading
  if (queue.length > 0) return SHOWN_STATUSES.willDownload
  if (hasFile) return SHOWN_STATUSES.downloaded
  if (isAwaitingRelease) return SHOWN_STATUSES.awaitingRelease
  if (isSearching) return SHOWN_STATUSES.searching
  return SHOWN_STATUSES.notDownloadable
}
