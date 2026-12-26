import type { Track } from '@raven/core'
import {
  type DownloadQueueState,
  IGNORED,
  keepForOwner,
  keepReconciled,
  loadPersisted,
  reconcileDownloads,
  downloadKbpsOf,
  downloadKeyOf,
  keyOfEntry,
} from '@raven/native/headless'
import { UNCONFIGURED_STORAGE } from '@raven/ui/headless'
import { create, useStore } from 'zustand'
import { type StateStorage, createJSONStorage, persist } from 'zustand/middleware'

import { type DownloadDevice, createDownloadEngine } from '@/downloads/downloadEngine'
import {
  BYTES_PER_GB,
  DOWNLOAD_OUTCOMES,
  DOWNLOAD_SOURCES,
  DOWNLOAD_STATUSES,
  type DownloadCollection,
  type DownloadEntry,
  type DownloadOutcome,
  type DownloadsValues,
  committedBytesOf,
  downloadsOf,
  estimateOf,
  foldersLeftOf,
  foldersOfEntry,
  isDone,
  isFetchWanted,
  queuedEntryOf,
  unheldOf,
} from '@/downloads/downloadEntries'
import { useWrenPrefs } from '@/stores/wrenPrefs'

// The key the downloads are stored under in AsyncStorage.
export const DOWNLOADS_KEY = 'wren.downloads'

const QUEUED: DownloadOutcome = { kind: DOWNLOAD_OUTCOMES.queued }

type DownloadTracksProps = {
  serverId: string
  tracks: readonly Track[]
  collection: DownloadCollection
}

type RemoveProps = { serverId: string; collection: DownloadCollection }

type KeepForProps = { accountId: string | null }

type Downloads = DownloadsValues & {
  // Queues the tracks not yet downloaded and fetches them behind the answer: queued, or refused.
  downloadTracks: (props: DownloadTracksProps) => Promise<DownloadOutcome>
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

// Deletes `folders` from the disk the queue was handed, each whether or not another fails.
const removeFolders = async (folders: readonly string[]): Promise<void> => {
  const { disk } = downloadQueue.deviceOf()
  await Promise.allSettled(folders.map((folder) => disk.remove(folder)))
}

/**
 * Wren's downloads: each track its own file, or AAC where this device's player cannot decode it,
 * under `downloads/<serverId>/<mediaId>/media.<container>` with its album's cover beside it, with
 * its `Track` and its album's summary so the Downloads list plays with no server. Two download at
 * once (`downloadEngine.ts`). A download that would take the downloads, those on their way
 * included, past "Storage limit" is refused. The downloads belong to the account that signed in on
 * this device (`ownerId`): another account signing in removes them (`keepFor`). An album or a
 * playlist holds its tracks, and a track two of them share goes only once neither holds it.
 * Persisted to AsyncStorage and guarded when read.
 */
export const useDownloads = create<Downloads>()(
  persist(
    (set, get) => {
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

      return {
        ownerId: null,
        entries: {},
        playlists: {},
        downloadTracks: async ({ serverId, tracks, collection }) => {
          const { storageLimitGb } = useWrenPrefs.getState()
          const { entries, playlists } = get()
          const keptOf = (track: Track): DownloadEntry | undefined =>
            entries[downloadKeyOf({ serverId, id: track.id })]
          const { audioPlatform } = downloadQueue.deviceOf()
          const asked = tracks.map((track) => ({
            track,
            kbps: downloadKbpsOf({ track, platform: audioPlatform }),
            kept: keptOf(track),
          }))
          const needed = estimateOf(asked.filter(isFetchWanted))
          if (
            storageLimitGb !== null &&
            committedBytesOf(entries) + needed > storageLimitGb * BYTES_PER_GB
          ) {
            return { kind: DOWNLOAD_OUTCOMES.full, limitGb: storageLimitGb }
          }
          const album = collection.kind === DOWNLOAD_SOURCES.album ? collection.album : null
          const queueStamp = downloadQueue.nextStamp()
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
          const queued = asked.map((each) =>
            queuedEntryOf({ ...each, serverId, album, queueStamp }),
          )
          set((state) => ({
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
          downloadQueue.start().catch(IGNORED)
          return QUEUED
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
          await downloadQueue.deviceOf().disk.removeAll()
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
        saved === undefined
          ? current
          : {
              ...current,
              ...downloadsOf({ saved, audioPlatform: downloadQueue.deviceOf().audioPlatform }),
            },
    },
  ),
)

// The engine under the downloads: the workers, the device and each queuing's stamp.
export const downloadQueue = createDownloadEngine({
  entries: () => useDownloads.getState().entries,
  put: (entry) =>
    useDownloads.setState((state) => ({
      entries: { ...state.entries, [keyOfEntry(entry)]: entry },
    })),
})

type QueueSelector<T> = (state: DownloadQueueState<DownloadDevice>) => T

// Reads the download engine's state: how many fetches run, and the device they fetch with.
export const useDownloadQueue = <T>(selector: QueueSelector<T>): T =>
  useStore(downloadQueue.state, selector)

/**
 * Brings what was read back and what is on disk into line: a finished download whose file has
 * gone (the system cleared space, or the app was restored) is failed, to be fetched again, and
 * every folder no finished download holds, a stopped one's `.part` among them, is deleted.
 */
const reconcileDisk = async (): Promise<void> => {
  const read = useDownloads.getState().entries
  const checked = await reconcileDownloads({
    entries: read,
    disk: downloadQueue.deviceOf().disk,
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
export const configureDownloads = async ({ storage, ...device }: ConfigureDownloadsProps) => {
  downloadQueue.configure(device)
  await loadPersisted({ store: useDownloads, storage })
  await reconcileDisk()
}
