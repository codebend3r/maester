import type { Track } from '@raven/core'
import {
  type DiskSource,
  type DownloadDisk,
  IGNORED,
  type MediaSources,
  UNCONFIGURED_DISK,
  folderOfPath,
  keepForOwner,
  keepReconciled,
  loadPersisted,
  reconcileDownloads,
} from '@raven/native/headless'
import { UNCONFIGURED_STORAGE } from '@raven/ui/headless'
import { DOWNLOAD_COPY } from '@raven/wren'
import { create } from 'zustand'
import { type StateStorage, createJSONStorage, persist } from 'zustand/middleware'

import {
  BYTES_PER_GB,
  DOWNLOAD_SOURCES,
  DOWNLOAD_STATUSES,
  type DownloadCollection,
  type DownloadEntry,
  type DownloadsValues,
  committedBytesOf,
  coverPathOf,
  downloadKeyOf,
  downloadsOf,
  estimateOf,
  foldersLeftOf,
  foldersOfEntry,
  heldFoldersOf,
  isDone,
  isFetchWanted,
  keyOfEntry,
  queuedEntryOf,
  unheldOf,
} from '@/downloads/downloadEntries'
import { useWrenPrefs } from '@/stores/wrenPrefs'

// The key the downloads are stored under in AsyncStorage.
export const DOWNLOADS_KEY = 'wren.downloads'

// How many tracks download at once, each its own file.
const DOWNLOADS_AT_ONCE = 2

// Where a server's tracks download from; null for a server this device no longer holds.
type SourcesOf = (serverId: string) => Pick<MediaSources, 'trackSource'> | null

type CoverOfProps = { serverId: string; track: Track }

// Where a track's album cover is fetched from, with its headers; null when it has none.
type CoverOf = (props: CoverOfProps) => Promise<DiskSource | null>

type DownloadDevice = {
  disk: DownloadDisk
  sourcesOf: SourcesOf
  coverOf: CoverOf
}

type DownloadTracksProps = {
  serverId: string
  tracks: readonly Track[]
  collection: DownloadCollection
}

type RemoveProps = { serverId: string; collection: DownloadCollection }

type KeepForProps = { accountId: string | null }

type Downloads = DownloadsValues & {
  device: DownloadDevice
  // How many tracks are being fetched now.
  running: number
  // How many tracks this run has queued, which stamps each with its own `queueStamp`.
  queuedCount: number
  // Queues the tracks not yet downloaded and fetches them; resolves the refusal's words, or null.
  downloadTracks: (props: DownloadTracksProps) => Promise<string | null>
  // Lets go of an album or a playlist: its tracks go, files too, unless another download holds them.
  remove: (props: RemoveProps) => Promise<void>
  // Removes every download, keeping their owner.
  removeAll: () => Promise<void>
  /**
   * Claims the downloads for `accountId`, signed in, when they have no owner; removes them all
   * when it is not their owner, makes it the owner, and answers true; keeps them otherwise.
   */
  keepFor: (props: KeepForProps) => Promise<boolean>
}

// Holds the place of the device until `configureDownloads`: every fetch fails, and nothing is on disk.
const UNCONFIGURED_DEVICE: DownloadDevice = {
  disk: UNCONFIGURED_DISK,
  sourcesOf: () => null,
  coverOf: async () => null,
}

/**
 * Wren's downloads: each track its own file, never converted, under
 * `downloads/<serverId>/<mediaId>/media.<container>` with its album's cover beside it, with its `Track`
 * and its album's summary so the Downloads list plays with no server. Two download at once. A
 * download that would take the downloads, those on their way included, past "Storage limit" is
 * refused. The downloads belong to the account that signed in on this device (`ownerId`):
 * another account signing in removes them (`keepFor`). An album or a playlist holds its tracks,
 * and a track two of them share goes only once neither holds it. Persisted to AsyncStorage and guarded when read.
 */
export const useDownloads = create<Downloads>()(
  persist(
    (set, get) => {
      type PutProps = { entry: DownloadEntry }

      const put = ({ entry }: PutProps) =>
        set((state) => ({ entries: { ...state.entries, [keyOfEntry(entry)]: entry } }))

      // The covers being fetched now, by path, so two tracks of one album fetch it once.
      const coversUnderway = new Map<string, Promise<string | null>>()

      // The album cover's path once on disk, or null; a cover that fails costs the track nothing.
      const fetchCover = async (entry: DownloadEntry): Promise<string | null> => {
        const { disk, coverOf } = get().device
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

      // What a fetch learns of its track: whether it is whole, and its bytes and cover.
      type Fetched = Pick<DownloadEntry, 'bytes' | 'coverPath' | 'status'>

      // The entry as the store holds it, while it is still the queuing a fetch was started for.
      const currentOf = (entry: DownloadEntry): DownloadEntry | undefined => {
        const now = get().entries[keyOfEntry(entry)]
        return now?.queueStamp === entry.queueStamp ? now : undefined
      }

      const fetchOne = async (entry: DownloadEntry): Promise<Fetched> => {
        const { disk, sourcesOf } = get().device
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
          const coverPath = await fetchCover(entry)
          return { bytes, coverPath, status: DOWNLOAD_STATUSES.done }
        } catch {
          return { bytes: 0, coverPath: null, status: DOWNLOAD_STATUSES.failed }
        }
      }

      const removeFolders = async (folders: readonly string[]): Promise<void> => {
        const { disk } = get().device
        await Promise.allSettled(folders.map((folder) => disk.remove(folder)))
      }

      // Fetches the queued tracks one after another, until none is left.
      const runQueue = async (): Promise<void> => {
        const next = Object.values(get().entries).find(
          ({ status }) => status === DOWNLOAD_STATUSES.queued,
        )
        if (next === undefined) return
        put({ entry: { ...next, status: DOWNLOAD_STATUSES.downloading } })
        const fetched = await fetchOne(next)
        const now = get().entries[keyOfEntry(next)]
        const current = currentOf(next)
        /**
         * Removed while it downloaded, what it wrote goes too, its album's cover with it unless
         * another track still holds that, and a failure leaves no file.
         * Removed and queued again, the folder is the newer fetch's, and this one, done or
         * failed, lands nowhere.
         */
        if (now === undefined) {
          await removeFolders(
            foldersLeftOf({
              released: [next],
              remaining: Object.values(get().entries),
              foldersOf: heldFoldersOf,
            }),
          )
        }
        if (current !== undefined && fetched.status === DOWNLOAD_STATUSES.failed) {
          await removeFolders([folderOfPath(next.path)])
        }
        if (current !== undefined) put({ entry: { ...current, ...fetched } })
        return runQueue()
      }

      type DropUnheldProps = { keys: readonly string[] }

      /**
       * Deletes the entries among `keys` no download holds any more, and their folders: each
       * track's own, and its album's cover once no track left wears it or is on its way to.
       */
      const dropUnheld = async ({ keys }: DropUnheldProps): Promise<void> => {
        const { entries, playlists } = get()
        const gone = new Set(unheldOf({ entries, playlists, keys }))
        if (gone.size === 0) return
        const folders = foldersLeftOf({
          released: [...gone].flatMap((key) => entries[key] ?? []),
          remaining: Object.entries(entries).flatMap(([key, entry]) =>
            gone.has(key) ? [] : [entry],
          ),
          foldersOf: foldersOfEntry,
        })
        set((state) => ({
          entries: Object.fromEntries(
            Object.entries(state.entries).filter(([key]) => !gone.has(key)),
          ),
        }))
        await removeFolders(folders)
      }

      const worker = async (): Promise<void> => {
        set((state) => ({ running: state.running + 1 }))
        try {
          await runQueue()
        } finally {
          set((state) => ({ running: state.running - 1 }))
        }
      }

      return {
        ownerId: null,
        entries: {},
        playlists: {},
        device: UNCONFIGURED_DEVICE,
        running: 0,
        queuedCount: 0,
        downloadTracks: async ({ serverId, tracks, collection }) => {
          const { storageLimitGb } = useWrenPrefs.getState()
          const { entries, playlists, queuedCount } = get()
          const keptOf = (track: Track): DownloadEntry | undefined =>
            entries[downloadKeyOf({ serverId, id: track.id })]
          const wanted = tracks.filter((track) => isFetchWanted(keptOf(track)))
          const needed = estimateOf(wanted)
          if (
            storageLimitGb !== null &&
            committedBytesOf(entries) + needed > storageLimitGb * BYTES_PER_GB
          ) {
            return DOWNLOAD_COPY.full(storageLimitGb)
          }
          const album = collection.kind === DOWNLOAD_SOURCES.album ? collection.album : null
          const queueStamp = queuedCount + 1
          const saved =
            collection.kind === DOWNLOAD_SOURCES.playlist
              ? {
                  key: downloadKeyOf({ serverId, id: collection.playlist.id }),
                  playlist: {
                    serverId,
                    playlist: collection.playlist,
                    mediaIds: tracks.map(({ id }) => id),
                  },
                }
              : null
          // A playlist downloaded again lets go of the tracks that have left it since.
          const left = (saved === null ? [] : (playlists[saved.key]?.mediaIds ?? []))
            .filter((id) => !tracks.some((track) => track.id === id))
            .map((id) => downloadKeyOf({ serverId, id }))
          const queued = tracks.map((track) =>
            queuedEntryOf({
              serverId,
              track,
              kept: keptOf(track),
              album,
              queueStamp,
            }),
          )
          set((state) => ({
            queuedCount: queueStamp,
            entries: {
              ...state.entries,
              ...Object.fromEntries(queued.map((entry) => [keyOfEntry(entry), entry])),
            },
            playlists:
              saved === null
                ? state.playlists
                : { ...state.playlists, [saved.key]: saved.playlist },
          }))
          await dropUnheld({ keys: left })
          // The tracks come in behind the answer: the press is answered as soon as they are queued.
          const idle = Math.max(0, DOWNLOADS_AT_ONCE - get().running)
          Promise.all(Array.from({ length: idle }, worker)).catch(IGNORED)
          return null
        },
        remove: async ({ serverId, collection }) => {
          const { entries, playlists } = get()
          switch (collection.kind) {
            case DOWNLOAD_SOURCES.album: {
              const released = Object.entries(entries).filter(
                ([, entry]) =>
                  entry.serverId === serverId && (entry.album?.id ?? null) === collection.album.id,
              )
              set((state) => ({
                entries: {
                  ...state.entries,
                  ...Object.fromEntries(
                    released.map(([key, entry]) => [key, { ...entry, album: null }]),
                  ),
                },
              }))
              return dropUnheld({ keys: released.map(([key]) => key) })
            }
            case DOWNLOAD_SOURCES.playlist: {
              const playlistKey = downloadKeyOf({ serverId, id: collection.playlist.id })
              const released = (playlists[playlistKey]?.mediaIds ?? []).map((id) =>
                downloadKeyOf({ serverId, id }),
              )
              set((state) => ({
                playlists: Object.fromEntries(
                  Object.entries(state.playlists).filter(([key]) => key !== playlistKey),
                ),
              }))
              return dropUnheld({ keys: released })
            }
            default: {
              const unknown: never = collection
              return unknown
            }
          }
        },
        removeAll: async () => {
          set({ entries: {}, playlists: {} })
          await get().device.disk.removeAll()
        },
        keepFor: ({ accountId }) =>
          keepForOwner({
            ownerId: get().ownerId,
            accountId,
            removeAll: get().removeAll,
            own: (ownerId) => set({ ownerId }),
          }),
      }
    },
    {
      name: DOWNLOADS_KEY,
      storage: createJSONStorage(() => UNCONFIGURED_STORAGE),
      skipHydration: true,
      partialize: ({ ownerId, entries, playlists }) => ({ ownerId, entries, playlists }),
      // Nothing saved yet keeps what is held: a download started before the read lands.
      merge: (saved, current) =>
        saved === undefined ? current : { ...current, ...downloadsOf(saved) },
    },
  ),
)

/**
 * Brings what was read back and what is on disk into line: a finished download whose file has
 * gone (the system cleared space, or the app was restored) is failed, to be fetched again, and
 * every folder no finished download holds, a stopped one's `.part` among them, is deleted.
 */
const reconcileDisk = async (): Promise<void> => {
  const { entries: read, device } = useDownloads.getState()
  const checked = await reconcileDownloads({
    entries: read,
    disk: device.disk,
    isDone,
    pathOf: (entry) => entry.path,
    foldersOf: foldersOfEntry,
    failed: (entry) => ({ ...entry, bytes: 0, coverPath: null, status: DOWNLOAD_STATUSES.failed }),
  })
  useDownloads.setState((state) => ({
    entries: keepReconciled({ read, checked, now: state.entries }),
  }))
}

type ConfigureDownloadsProps = { storage: StateStorage } & DownloadDevice

// Gives the downloads their storage, disk and servers, reads them back, and squares them with the disk.
export const configureDownloads = async ({
  storage,
  disk,
  sourcesOf,
  coverOf,
}: ConfigureDownloadsProps) => {
  useDownloads.setState({ device: { disk, sourcesOf, coverOf } })
  await loadPersisted({ store: useDownloads, storage })
  await reconcileDisk()
}
