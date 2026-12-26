import { AUDIO_PLATFORMS, type AudioPlatform, type Track } from '@raven/core'
import {
  DOWNLOAD_SOURCES,
  type DiskSource,
  type DownloadAsk,
  type DownloadDisk,
  type QueueFetchProps,
  type SourceOutcome,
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
import { noteReading, settleReading } from '@/downloads/downloadProgress'

// How many tracks download at once, each its own file.
const DOWNLOADS_AT_ONCE = 2

// Where one track's bytes come from, by a ticket asked for anew each time.
type SourceOf = (ask: DownloadAsk) => Promise<SourceOutcome>

// Where a server's tracks download from; null for a server this device no longer holds.
type SourceFrom = (serverId: string) => SourceOf | null

type CoverOfProps = { serverId: string; track: Track }

// Where a track's album cover is fetched from, with its headers; null when it has none.
type CoverOf = (props: CoverOfProps) => Promise<DiskSource | null>

export type DownloadDevice = {
  disk: DownloadDisk
  // Whose player plays the downloads here, which says what it can decode.
  audioPlatform: AudioPlatform
  sourceFrom: SourceFrom
  coverOf: CoverOf
}

// Holds the place of the device until `configureDownloads`: every fetch fails, and nothing is on disk.
const UNCONFIGURED_DEVICE: DownloadDevice = {
  disk: UNCONFIGURED_DISK,
  audioPlatform: AUDIO_PLATFORMS.apple,
  sourceFrom: () => null,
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
 * Wren's download engine over its store: two tracks at a time, each the track's own file, or AAC
 * where this device's player cannot decode it, with its album's cover beside it, fetched once for
 * every track of the album.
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
        source === null ? null : disk.fetchPicture({ source, path }).then(() => path),
      )
      .catch(() => null)
      .finally(() => coversUnderway.delete(path))
    coversUnderway.set(path, fetching)
    return fetching
  }

  const fetchOne = async ({ entry, device }: FetchQueuedProps): Promise<Fetched> => {
    const { disk, sourceFrom } = device
    try {
      const sourceOf = sourceFrom(entry.serverId)
      if (sourceOf === null) throw new Error(DOWNLOAD_COPY.unreachable)
      const askForSource = async (): Promise<DiskSource> => {
        const outcome = await sourceOf({
          kind: DOWNLOAD_SOURCES.track,
          mediaId: entry.mediaId,
          kbps: entry.kbps,
        })
        if (!outcome.ok) throw new Error(outcome.message)
        return outcome.source
      }
      const source = await askForSource()
      /**
       * What an earlier version saved in the folder goes before this fetch replaces it, unless the
       * track was let go of or queued again meanwhile, and the folder is no longer this fetch's.
       */
      if (currentOf(entry) !== undefined) await disk.remove(folderOfPath(entry.path))
      const bytes = await disk.fetch({
        source,
        renew: askForSource,
        path: entry.path,
        signal: null,
        // A track let go of or queued again meanwhile is no longer this fetch's to tell of.
        onProgress: (reading) => {
          if (currentOf(entry) !== undefined) noteReading({ entry, reading })
        },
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
     * Removed and queued again, the folder and the reading are the newer fetch's, and this one,
     * done or failed, lands nowhere.
     */
    if (now !== undefined && current === undefined) return
    /**
     * Removed while it downloaded, what it wrote goes too, its album's cover with it unless
     * another track still holds that, and a failure leaves no file.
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
    settleReading({ entry: next, entries: entries() })
  }

  return createDownloadQueue<DownloadEntry, DownloadDevice>({
    device: UNCONFIGURED_DEVICE,
    workers: DOWNLOADS_AT_ONCE,
    keyOf: keyOfEntry,
    claimNext,
    fetchOne: fetchQueued,
  })
}
