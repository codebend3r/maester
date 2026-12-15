import type { Track } from '@raven/core'
import {
  type DiskSource,
  type DownloadDisk,
  type MediaSources,
  type QueueFetchProps,
  UNCONFIGURED_DISK,
  createDownloadQueue,
  folderOfPath,
  keyOfEntry,
} from '@raven/native/headless'
import { DOWNLOAD_COPY } from '@raven/wren'

import {
  DOWNLOAD_STATUSES,
  type DownloadEntry,
  coverPathOf,
  foldersLeftOf,
  heldFoldersOf,
} from '@/downloads/downloadEntries'

// How many tracks download at once, each its own file.
const DOWNLOADS_AT_ONCE = 2

// Where a server's tracks download from; null for a server this device no longer holds.
type SourcesOf = (serverId: string) => Pick<MediaSources, 'trackSource'> | null

type CoverOfProps = { serverId: string; track: Track }

// Where a track's album cover is fetched from, with its headers; null when it has none.
type CoverOf = (props: CoverOfProps) => Promise<DiskSource | null>

export type DownloadDevice = {
  disk: DownloadDisk
  sourcesOf: SourcesOf
  coverOf: CoverOf
}

// Holds the place of the device until `configureDownloads`: every fetch fails, and nothing is on disk.
const UNCONFIGURED_DEVICE: DownloadDevice = {
  disk: UNCONFIGURED_DISK,
  sourcesOf: () => null,
  coverOf: async () => null,
}

type DownloadEngineProps = {
  // The entries as the store holds them now.
  entries: () => Record<string, DownloadEntry>
  // Writes one entry into the store under its key.
  put: (entry: DownloadEntry) => void
}

// What a fetch learns of its track: whether it is whole, and its bytes and cover.
type Fetched = Pick<DownloadEntry, 'bytes' | 'coverPath' | 'status'>

type FetchQueuedProps = QueueFetchProps<DownloadEntry, DownloadDevice>

type RemoveFoldersProps = { disk: DownloadDisk; folders: readonly string[] }

const removeFolders = async ({ disk, folders }: RemoveFoldersProps): Promise<void> => {
  await Promise.allSettled(folders.map((folder) => disk.remove(folder)))
}

/**
 * Wren's download engine over its store: two tracks at a time, each the track's own file,
 * never converted, with its album's cover beside it, fetched once for every track of the album.
 */
export const createDownloadEngine = ({ entries, put }: DownloadEngineProps) => {
  // The covers being fetched now, by path, so two tracks of one album fetch it once.
  const coversUnderway = new Map<string, Promise<string | null>>()

  // The entry as the store holds it, while it is still the queuing a fetch was started for.
  const currentOf = (entry: DownloadEntry): DownloadEntry | undefined => {
    const now = entries()[keyOfEntry(entry)]
    return now?.queueStamp === entry.queueStamp ? now : undefined
  }

  type FetchCoverProps = { entry: DownloadEntry; device: DownloadDevice }

  // The album cover's path once on disk, or null; a cover that fails costs the track nothing.
  const fetchCover = async ({
    entry,
    device: { disk, coverOf },
  }: FetchCoverProps): Promise<string | null> => {
    const path = coverPathOf(entry)
    if (disk.exists(path)) return path
    const underway = coversUnderway.get(path)
    if (underway !== undefined) return underway
    const fetching = coverOf({ serverId: entry.serverId, track: entry.track })
      .then((source) =>
        source === null
          ? null
          : disk.fetch({ source, path, signal: null, onProgress: null }).then(() => path),
      )
      .catch(() => null)
      .finally(() => coversUnderway.delete(path))
    coversUnderway.set(path, fetching)
    return fetching
  }

  const fetchOne = async ({ entry, device }: FetchQueuedProps): Promise<Fetched> => {
    const { disk, sourcesOf } = device
    try {
      const sources = sourcesOf(entry.serverId)
      if (sources === null) throw new Error(DOWNLOAD_COPY.unreachable)
      // The track's own file, never a transcode: a download keeps every bit of the original.
      const outcome = await sources.trackSource({ mediaId: entry.mediaId, kbps: null })
      /**
       * A transcode an earlier version saved in the folder goes before its file replaces it,
       * unless the track was let go of or queued again meanwhile, and the folder is no longer this fetch's.
       */
      if (currentOf(entry) !== undefined) await disk.remove(folderOfPath(entry.path))
      if (!outcome.ok) throw new Error(outcome.message)
      const bytes = await disk.fetch({
        source: outcome.source,
        path: entry.path,
        signal: null,
        onProgress: null,
      })
      const coverPath = await fetchCover({ entry, device })
      return { bytes, coverPath, status: DOWNLOAD_STATUSES.done }
    } catch {
      return { bytes: 0, coverPath: null, status: DOWNLOAD_STATUSES.failed }
    }
  }

  // Takes the first queued track, marking it under way.
  const claimNext = (): DownloadEntry | null => {
    const next = Object.values(entries()).find(({ status }) => status === DOWNLOAD_STATUSES.queued)
    if (next === undefined) return null
    put({ ...next, status: DOWNLOAD_STATUSES.downloading })
    return next
  }

  const fetchQueued = async (props: FetchQueuedProps): Promise<void> => {
    const { entry: next, device } = props
    const fetched = await fetchOne(props)
    const now = entries()[keyOfEntry(next)]
    const current = currentOf(next)
    /**
     * Removed while it downloaded, what it wrote goes too, its album's cover with it unless
     * another track still holds that, and a failure leaves no file.
     * Removed and queued again, the folder is the newer fetch's, and this one, done or
     * failed, lands nowhere.
     */
    if (now === undefined) {
      await removeFolders({
        disk: device.disk,
        folders: foldersLeftOf({
          released: [next],
          remaining: Object.values(entries()),
          foldersOf: heldFoldersOf,
        }),
      })
    }
    if (current !== undefined && fetched.status === DOWNLOAD_STATUSES.failed) {
      await removeFolders({ disk: device.disk, folders: [folderOfPath(next.path)] })
    }
    if (current !== undefined) put({ ...current, ...fetched })
  }

  return createDownloadQueue<DownloadEntry, DownloadDevice>({
    device: UNCONFIGURED_DEVICE,
    workers: DOWNLOADS_AT_ONCE,
    keyOf: keyOfEntry,
    claimNext,
    fetchOne: fetchQueued,
  })
}
