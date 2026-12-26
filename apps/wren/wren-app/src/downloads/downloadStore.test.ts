import { beforeEach, describe, expect, it } from 'bun:test'
import {
  AUDIO_BITRATES,
  AUDIO_CODECS,
  AUDIO_PLATFORMS,
  type AudioPlatform,
  type PlaylistSummary,
  type Track,
} from '@raven/core'
import {
  DOWNLOADS_FOLDER,
  DOWNLOAD_SOURCES as NATIVE_SOURCES,
  type DownloadDisk,
  type DownloadReading,
  downloadKeyOf,
} from '@raven/native/headless'
import type { StateStorage } from 'zustand/middleware'

import {
  DOWNLOAD_OUTCOMES,
  DOWNLOAD_SOURCES,
  DOWNLOAD_STATUSES,
  isUnderway,
} from '@/downloads/downloadEntries'
import { useDownloadProgress } from '@/downloads/downloadProgress'
import {
  DOWNLOADS_KEY,
  configureDownloads,
  downloadQueue,
  useDownloads,
} from '@/downloads/downloadStore'
import { DEFAULT_WREN_PREFS, useWrenPrefs } from '@/stores/wrenPrefs'
import { ALBUM, SERVER_ID, trackFor } from '@/test/downloadEntry'

const PLAYLIST: PlaylistSummary = {
  id: 9,
  name: 'Road trip',
  trackCount: 1,
  duration: 20,
  createdAt: '2026-10-01T00:00:00Z',
  updatedAt: '2026-10-01T00:00:00Z',
  isShared: false,
  isOwn: true,
}

const FIRST = trackFor({ id: 31, number: 1, duration: 20 })
const SECOND = trackFor({ id: 32, number: 2, duration: 20 })

// An Apple Lossless track, which ExoPlayer plays silent and AVPlayer decodes.
const ALAC: Track = {
  ...trackFor({ id: 33, number: 6, duration: 20 }),
  container: 'm4a',
  codec: AUDIO_CODECS.alac,
}

// A FLAC 20,000 seconds long, which at its 900 kbps takes 2.25 GB.
const LONG = trackFor({ id: 40, number: 3, duration: 20_000 })

// Two FLACs 10,000 seconds long, 1.125 GB each at 900 kbps: each fits a 2 GB limit, both do not.
const HALF_A = trackFor({ id: 41, number: 4, duration: 10_000 })
const HALF_B = trackFor({ id: 42, number: 5, duration: 10_000 })

const memoryStorage = (): StateStorage => {
  const items = new Map<string, string>()
  return {
    getItem: (name) => items.get(name) ?? null,
    setItem: (name, value) => {
      items.set(name, value)
    },
    removeItem: (name) => {
      items.delete(name)
    },
  }
}

const BYTES = 1_000

const keyOf = (id: number) => downloadKeyOf({ serverId: SERVER_ID, id })

const folderOf = (path: string) => path.split('/').slice(0, -1).join('/')

/**
 * A disk in memory: a fetch writes the `.part`, then fails for an address in `failing` or moves
 * it into place. `files` is every path on it.
 */
const memoryDisk = (failing: readonly string[] = []) => {
  const files = new Set<string>()
  const disk: DownloadDisk = {
    fetch: async ({ source, path }) => {
      files.add(`${path}.part`)
      if (failing.some((uri) => source.uri.includes(uri))) throw new Error('cut off')
      files.delete(`${path}.part`)
      files.add(path)
      return BYTES
    },
    fetchPicture: async ({ source, path }) => {
      await disk.fetch({
        source,
        renew: async () => source,
        path,
        signal: null,
        onProgress: null,
      })
    },
    uriOf: (path) => `file:///documents/${path}`,
    exists: (path) => files.has(path),
    folders: () => [...new Set([...files].map(folderOf))],
    remove: async (folder) => {
      ;[...files]
        .filter((file) => file.startsWith(`${folder}/`))
        .forEach((file) => files.delete(file))
    },
    removeAll: async () => {
      ;[...files]
        .filter((file) => file.startsWith(`${DOWNLOADS_FOLDER}/`))
        .forEach((file) => files.delete(file))
    },
    freeBytes: () => null,
  }
  return { disk, files }
}

type SetUpProps = {
  failing?: readonly string[]
  // What each track's source waits on before it answers; resolved at once by default.
  hold?: Promise<void>
  storage?: StateStorage
  // Files already on the disk before the downloads are read back.
  onDisk?: readonly string[]
  // What each fetch of a track waits on before it writes; resolved at once by default.
  writeHold?: (path: string) => Promise<void>
  // What each fetch of a track says it has in before it waits; nothing by default.
  reading?: DownloadReading
  // Whose player the downloads are for; an iPhone's by default.
  audioPlatform?: AudioPlatform
}

const setUp = async ({
  failing = [],
  hold = Promise.resolve(),
  storage = memoryStorage(),
  onDisk = [],
  writeHold = async () => undefined,
  reading,
  audioPlatform = AUDIO_PLATFORMS.apple,
}: SetUpProps = {}) => {
  const memory = memoryDisk(failing)
  const { files } = memory
  const disk: DownloadDisk = {
    ...memory.disk,
    fetch: async (props) => {
      if (reading !== undefined) props.onProgress?.(reading)
      await writeHold(props.path)
      return memory.disk.fetch(props)
    },
  }
  onDisk.forEach((file) => files.add(file))
  const asked: (number | null)[] = []
  const coversAsked: number[] = []
  await configureDownloads({
    storage,
    disk,
    audioPlatform,
    sourceFrom: (serverId) =>
      serverId === SERVER_ID
        ? async (ask) => {
            if (ask.kind !== NATIVE_SOURCES.track) throw new Error('Only tracks download')
            const { kbps } = ask
            asked.push(kbps)
            await hold
            return {
              ok: true,
              source: { uri: `https://raven.example/${ask.mediaId}?kbps=${kbps}`, headers: {} },
            }
          }
        : null,
    coverOf: async ({ track }) => {
      coversAsked.push(track.albumId)
      return { uri: `https://raven.example/covers/${track.albumId}`, headers: {} }
    },
  })
  return { files, asked, coversAsked }
}

// Waits a turn of the event loop at a time until `isDone` holds.
const until = async (isDone: () => boolean): Promise<void> => {
  if (isDone()) return
  await new Promise((resolve) => setTimeout(resolve, 0))
  return until(isDone)
}

// Waits for the queued tracks to land: `downloadTracks` answers as soon as they are queued.
const untilSettled = () =>
  until(() => !Object.values(useDownloads.getState().entries).some(isUnderway))

// Waits for every fetch to end, a stale one's included.
const untilIdle = () => until(() => downloadQueue.state.getState().running === 0)

const albumOf = { kind: DOWNLOAD_SOURCES.album, album: ALBUM } as const

const playlistOf = { kind: DOWNLOAD_SOURCES.playlist, playlist: PLAYLIST } as const

const trackFolder = (id: number) => `${DOWNLOADS_FOLDER}/${SERVER_ID}/${id}`

// The album's one cover, which each of its tracks wears.
const ALBUM_COVER = `${DOWNLOADS_FOLDER}/${SERVER_ID}/cover-${ALBUM.id}/cover.jpg`

describe('useDownloads', () => {
  beforeEach(() => {
    useWrenPrefs.setState(DEFAULT_WREN_PREFS)
    useDownloads.setState({ ownerId: null, entries: {}, playlists: {} })
  })

  it('belongs to the account that signed in first, and goes only when another account signs in', async () => {
    const { files } = await setUp()
    const { keepFor } = useDownloads.getState()
    expect(await keepFor({ accountId: null })).toBe(false)
    expect(useDownloads.getState().ownerId).toBeNull()
    expect(await keepFor({ accountId: 'u1' })).toBe(false)
    expect(useDownloads.getState().ownerId).toBe('u1')
    await useDownloads
      .getState()
      .downloadTracks({ serverId: SERVER_ID, tracks: [FIRST], collection: albumOf })
    await untilSettled()

    expect(await keepFor({ accountId: null })).toBe(false)
    expect(await keepFor({ accountId: 'u1' })).toBe(false)
    expect(Object.keys(useDownloads.getState().entries)).toEqual([keyOf(FIRST.id)])

    expect(await keepFor({ accountId: 'u2' })).toBe(true)
    expect(useDownloads.getState().entries).toEqual({})
    expect(useDownloads.getState().ownerId).toBe('u2')
    expect(files.size).toBe(0)
  })

  it('answers that another account came even when nothing was downloaded, so the car forgets its lists', async () => {
    await setUp()
    const { keepFor } = useDownloads.getState()
    expect(await keepFor({ accountId: 'u1' })).toBe(false)
    expect(await keepFor({ accountId: 'u2' })).toBe(true)
    expect(await keepFor({ accountId: 'u2' })).toBe(false)
  })

  it('lands a fetch only on the entry it was started for, not on one queued again since', async () => {
    const firstWrite = Promise.withResolvers<void>()
    const writes: string[] = []
    const { files } = await setUp({
      writeHold: async (path) => {
        writes.push(path)
        if (writes.length === 1) await firstWrite.promise
      },
    })
    const { downloadTracks, remove } = useDownloads.getState()
    const older = downloadTracks({ serverId: SERVER_ID, tracks: [FIRST], collection: albumOf })
    await Promise.resolve()
    await remove({ serverId: SERVER_ID, collection: albumOf })
    await downloadTracks({ serverId: SERVER_ID, tracks: [FIRST], collection: albumOf })
    await untilSettled()
    const newer = useDownloads.getState().entries[keyOf(FIRST.id)]
    expect(newer?.status).toBe(DOWNLOAD_STATUSES.done)

    firstWrite.resolve()
    await older
    await untilIdle()
    expect(useDownloads.getState().entries[keyOf(FIRST.id)]).toEqual(newer)
    expect(files.has(`${trackFolder(31)}/media.flac`)).toBe(true)
  })

  it('tells how far each song has come while it is fetched, and forgets it once all have landed', async () => {
    const write = Promise.withResolvers<void>()
    await setUp({ writeHold: () => write.promise, reading: { bytes: 250, total: BYTES } })
    await useDownloads
      .getState()
      .downloadTracks({ serverId: SERVER_ID, tracks: [FIRST, SECOND], collection: albumOf })
    const readings = () => useDownloadProgress.getState().readings
    await until(() => Object.keys(readings()).length === 2)
    expect(readings()[keyOf(FIRST.id)]).toEqual({ bytes: 250, total: BYTES })
    write.resolve()
    await untilIdle()
    expect(readings()).toEqual({})
  })

  it("lets a stale fetch's failure land nowhere, keeping the newer download's file", async () => {
    const firstWrite = Promise.withResolvers<void>()
    const writes: string[] = []
    const { files } = await setUp({
      writeHold: async (path) => {
        writes.push(path)
        if (writes.length > 1) return
        await firstWrite.promise
        throw new Error('cut off')
      },
    })
    const { downloadTracks, remove } = useDownloads.getState()
    const older = downloadTracks({ serverId: SERVER_ID, tracks: [FIRST], collection: albumOf })
    await Promise.resolve()
    await remove({ serverId: SERVER_ID, collection: albumOf })
    await downloadTracks({ serverId: SERVER_ID, tracks: [FIRST], collection: albumOf })
    await untilSettled()
    const newer = useDownloads.getState().entries[keyOf(FIRST.id)]
    expect(newer?.status).toBe(DOWNLOAD_STATUSES.done)

    firstWrite.resolve()
    await older
    await untilIdle()
    expect(useDownloads.getState().entries[keyOf(FIRST.id)]).toEqual(newer)
    expect(files.has(`${trackFolder(31)}/media.flac`)).toBe(true)
    expect(files.has(ALBUM_COVER)).toBe(true)
  })

  it("downloads an album's tracks as their own files, never converted, under the server's folder, with one cover for the album", async () => {
    const { files, asked } = await setUp()
    const refusal = await useDownloads
      .getState()
      .downloadTracks({ serverId: SERVER_ID, tracks: [FIRST, SECOND], collection: albumOf })
    expect(refusal).toEqual({ kind: DOWNLOAD_OUTCOMES.queued })
    await untilSettled()
    expect(asked).toEqual([null, null])
    expect([...files].toSorted()).toEqual([
      `${trackFolder(31)}/media.flac`,
      `${trackFolder(32)}/media.flac`,
      ALBUM_COVER,
    ])
    const entry = useDownloads.getState().entries[keyOf(FIRST.id)]
    expect(entry?.status).toBe(DOWNLOAD_STATUSES.done)
    expect(entry?.bytes).toBe(BYTES)
    expect(entry?.coverPath).toBe(ALBUM_COVER)
    expect(useDownloads.getState().entries[keyOf(SECOND.id)]?.coverPath).toBe(ALBUM_COVER)
    expect(entry?.album).toEqual(ALBUM)
    expect(entry?.track).toEqual(FIRST)
  })

  it("fetches an album's cover once for all its tracks, and lets it go with the album", async () => {
    const { files, coversAsked } = await setUp()
    const { downloadTracks, remove } = useDownloads.getState()
    await downloadTracks({ serverId: SERVER_ID, tracks: [FIRST, SECOND], collection: albumOf })
    await untilSettled()
    expect(coversAsked).toEqual([ALBUM.id])
    expect(files.has(ALBUM_COVER)).toBe(true)
    await remove({ serverId: SERVER_ID, collection: albumOf })
    expect(files.size).toBe(0)
  })

  it("keeps an album's cover while another of its tracks is on its way, so it is fetched once", async () => {
    const gate = Promise.withResolvers<void>()
    const { files, coversAsked } = await setUp({
      writeHold: (path) =>
        path.startsWith(trackFolder(SECOND.id)) ? gate.promise : Promise.resolve(),
    })
    const { downloadTracks, remove } = useDownloads.getState()
    await downloadTracks({ serverId: SERVER_ID, tracks: [FIRST], collection: playlistOf })
    await untilSettled()
    await downloadTracks({ serverId: SERVER_ID, tracks: [SECOND], collection: albumOf })
    await remove({ serverId: SERVER_ID, collection: playlistOf })
    expect(files.has(ALBUM_COVER)).toBe(true)
    gate.resolve()
    await untilSettled()
    expect(coversAsked).toEqual([ALBUM.id])
    expect(useDownloads.getState().entries[keyOf(SECOND.id)]?.coverPath).toBe(ALBUM_COVER)
  })

  it('answers a download as soon as its tracks are queued, before they land', async () => {
    const gate = Promise.withResolvers<void>()
    await setUp({ hold: gate.promise })
    const refusal = await useDownloads
      .getState()
      .downloadTracks({ serverId: SERVER_ID, tracks: [FIRST], collection: albumOf })
    expect(refusal).toEqual({ kind: DOWNLOAD_OUTCOMES.queued })
    expect(useDownloads.getState().entries[keyOf(FIRST.id)]?.status).toBe(
      DOWNLOAD_STATUSES.downloading,
    )
    gate.resolve()
    await untilSettled()
    expect(useDownloads.getState().entries[keyOf(FIRST.id)]?.status).toBe(DOWNLOAD_STATUSES.done)
  })

  it('refuses past the storage limit with the limit message, downloading nothing', async () => {
    const { files } = await setUp()
    useWrenPrefs.setState({ storageLimitGb: 2 })
    const refusal = await useDownloads
      .getState()
      .downloadTracks({ serverId: SERVER_ID, tracks: [FIRST, LONG], collection: albumOf })
    expect(refusal).toEqual({ kind: DOWNLOAD_OUTCOMES.full, limitGb: 2 })
    expect(useDownloads.getState().entries).toEqual({})
    expect(files.size).toBe(0)
  })

  it('counts the downloads still on their way against the limit', async () => {
    const gate = Promise.withResolvers<void>()
    await setUp({ hold: gate.promise })
    useWrenPrefs.setState({ storageLimitGb: 2 })
    const { downloadTracks } = useDownloads.getState()
    const first = downloadTracks({ serverId: SERVER_ID, tracks: [HALF_A], collection: albumOf })
    const second = await downloadTracks({
      serverId: SERVER_ID,
      tracks: [HALF_B],
      collection: albumOf,
    })
    expect(second).toEqual({ kind: DOWNLOAD_OUTCOMES.full, limitGb: 2 })
    gate.resolve()
    expect(await first).toEqual({ kind: DOWNLOAD_OUTCOMES.queued })
    expect(useDownloads.getState().entries[keyOf(HALF_B.id)]).toBeUndefined()
  })

  it('leaves a failed download failed, with no file and no part left behind', async () => {
    const { files } = await setUp({ failing: [`/${SECOND.id}?`] })
    await useDownloads
      .getState()
      .downloadTracks({ serverId: SERVER_ID, tracks: [FIRST, SECOND], collection: albumOf })
    await untilSettled()
    const { entries } = useDownloads.getState()
    expect(entries[keyOf(SECOND.id)]?.status).toBe(DOWNLOAD_STATUSES.failed)
    expect(entries[keyOf(FIRST.id)]?.status).toBe(DOWNLOAD_STATUSES.done)
    expect([...files].filter((file) => file.startsWith(trackFolder(32)))).toEqual([])
  })

  it("keeps one server's track apart from another's with the same media id", async () => {
    await setUp()
    await useDownloads
      .getState()
      .downloadTracks({ serverId: SERVER_ID, tracks: [FIRST], collection: albumOf })
    await untilSettled()
    await useDownloads
      .getState()
      .downloadTracks({ serverId: 'elsewhere', tracks: [FIRST], collection: albumOf })
    await untilSettled()
    const { entries } = useDownloads.getState()
    expect(entries[keyOf(FIRST.id)]?.status).toBe(DOWNLOAD_STATUSES.done)
    expect(entries[downloadKeyOf({ serverId: 'elsewhere', id: FIRST.id })]?.status).toBe(
      DOWNLOAD_STATUSES.failed,
    )
  })

  it('removes every download and the folder they are in, keeping their owner', async () => {
    const { files } = await setUp()
    await useDownloads.getState().keepFor({ accountId: 'u1' })
    await useDownloads
      .getState()
      .downloadTracks({ serverId: SERVER_ID, tracks: [FIRST, SECOND], collection: albumOf })
    await untilSettled()
    await useDownloads.getState().removeAll()
    expect(useDownloads.getState().entries).toEqual({})
    expect(useDownloads.getState().ownerId).toBe('u1')
    expect(files.size).toBe(0)
  })

  it('leaves no cover behind for a track removed while it downloaded', async () => {
    const gate = Promise.withResolvers<void>()
    const { files } = await setUp({ writeHold: () => gate.promise })
    await useDownloads
      .getState()
      .downloadTracks({ serverId: SERVER_ID, tracks: [FIRST], collection: albumOf })
    await useDownloads.getState().removeAll()
    gate.resolve()
    await untilIdle()
    expect(useDownloads.getState().entries).toEqual({})
    expect([...files]).toEqual([])
  })

  it('removes a playlist and its tracks', async () => {
    const { files } = await setUp()
    await useDownloads
      .getState()
      .downloadTracks({ serverId: SERVER_ID, tracks: [SECOND], collection: playlistOf })
    await untilSettled()
    expect(Object.keys(useDownloads.getState().playlists)).toEqual([keyOf(PLAYLIST.id)])
    await useDownloads.getState().remove({ serverId: SERVER_ID, collection: playlistOf })
    expect(useDownloads.getState().playlists).toEqual({})
    expect(useDownloads.getState().entries).toEqual({})
    expect(files.size).toBe(0)
  })

  it("keeps an album's track when a playlist that shares it is removed", async () => {
    const { files } = await setUp()
    const { downloadTracks } = useDownloads.getState()
    await downloadTracks({ serverId: SERVER_ID, tracks: [FIRST, SECOND], collection: albumOf })
    await untilSettled()
    await downloadTracks({ serverId: SERVER_ID, tracks: [FIRST], collection: playlistOf })
    await untilSettled()
    await useDownloads.getState().remove({ serverId: SERVER_ID, collection: playlistOf })
    expect(useDownloads.getState().entries[keyOf(FIRST.id)]?.album).toEqual(ALBUM)
    expect(files.has(`${trackFolder(31)}/media.flac`)).toBe(true)
  })

  it("keeps a playlist's track when an album that shares it is removed", async () => {
    const { files } = await setUp()
    const { downloadTracks } = useDownloads.getState()
    await downloadTracks({ serverId: SERVER_ID, tracks: [FIRST, SECOND], collection: albumOf })
    await untilSettled()
    await downloadTracks({ serverId: SERVER_ID, tracks: [FIRST], collection: playlistOf })
    await untilSettled()
    await useDownloads.getState().remove({ serverId: SERVER_ID, collection: albumOf })
    const { entries, playlists } = useDownloads.getState()
    expect(Object.keys(entries)).toEqual([keyOf(FIRST.id)])
    expect(entries[keyOf(FIRST.id)]?.album).toBeNull()
    expect(playlists[keyOf(PLAYLIST.id)]?.mediaIds).toEqual([FIRST.id])
    expect(files.has(`${trackFolder(31)}/media.flac`)).toBe(true)
    expect([...files].filter((file) => file.startsWith(trackFolder(32)))).toEqual([])
  })

  it('lets go of a track that left a playlist downloaded again', async () => {
    const { files } = await setUp()
    const { downloadTracks } = useDownloads.getState()
    await downloadTracks({ serverId: SERVER_ID, tracks: [FIRST, SECOND], collection: playlistOf })
    await untilSettled()
    await downloadTracks({ serverId: SERVER_ID, tracks: [FIRST], collection: playlistOf })
    await untilSettled()
    expect(Object.keys(useDownloads.getState().entries)).toEqual([keyOf(FIRST.id)])
    expect([...files].filter((file) => file.startsWith(trackFolder(32)))).toEqual([])
  })

  // A download an earlier version made: the server's 256 kbps transcode.
  const savedEntry = {
    mediaId: FIRST.id,
    serverId: SERVER_ID,
    kbps: AUDIO_BITRATES.standard,
    bytes: BYTES,
    path: `${trackFolder(31)}/media.m4a`,
    coverPath: null,
    track: FIRST,
    album: ALBUM,
    status: DOWNLOAD_STATUSES.done,
    queueStamp: 1,
  }

  type SavedOfProps = { entries: Record<string, unknown> }

  const savedOf = async ({ entries }: SavedOfProps): Promise<StateStorage> => {
    const storage = memoryStorage()
    await storage.setItem(DOWNLOADS_KEY, JSON.stringify({ state: { entries, playlists: {} } }))
    return storage
  }

  it('reads back a download stopped part way as failed, drops what is not an entry, and sweeps its part', async () => {
    const stopped = { ...savedEntry, status: DOWNLOAD_STATUSES.downloading }
    const storage = await savedOf({ entries: { [keyOf(31)]: stopped, other: { mediaId: 32 } } })
    const { files } = await setUp({ storage, onDisk: [`${trackFolder(31)}/media.m4a.part`] })
    expect(useDownloads.getState().entries).toEqual({
      [keyOf(31)]: { ...stopped, status: DOWNLOAD_STATUSES.failed },
    })
    expect(files.size).toBe(0)
  })

  it('fails a finished download whose file has gone, and sweeps the folders no download holds', async () => {
    const storage = await savedOf({ entries: { [keyOf(31)]: savedEntry } })
    const stray = `${trackFolder(99)}/media.flac`
    const { files } = await setUp({ storage, onDisk: [stray] })
    expect(useDownloads.getState().entries[keyOf(31)]?.status).toBe(DOWNLOAD_STATUSES.failed)
    expect(files.has(stray)).toBe(false)
  })

  it("replaces an earlier version's transcode with the track's own file when it is asked for again", async () => {
    const storage = await savedOf({ entries: { [keyOf(31)]: savedEntry } })
    const { files, asked } = await setUp({ storage, onDisk: [savedEntry.path] })
    expect(useDownloads.getState().entries[keyOf(31)]?.status).toBe(DOWNLOAD_STATUSES.done)
    await useDownloads
      .getState()
      .downloadTracks({ serverId: SERVER_ID, tracks: [FIRST], collection: albumOf })
    await untilSettled()
    const entry = useDownloads.getState().entries[keyOf(31)]
    expect(asked).toEqual([null])
    expect(entry?.kbps).toBeNull()
    expect(entry?.path).toBe(`${trackFolder(31)}/media.flac`)
    expect([...files].filter((file) => file.startsWith(trackFolder(31)))).toEqual([
      `${trackFolder(31)}/media.flac`,
    ])
  })

  it('keeps a finished download whose file is there', async () => {
    const storage = await savedOf({ entries: { [keyOf(31)]: savedEntry } })
    const { files } = await setUp({ storage, onDisk: [savedEntry.path] })
    expect(useDownloads.getState().entries[keyOf(31)]?.status).toBe(DOWNLOAD_STATUSES.done)
    expect(files.has(savedEntry.path)).toBe(true)
  })

  it('downloads ALAC as AAC on Android, whose player plays the file silent, and keeps it when asked again', async () => {
    const { files, asked } = await setUp({ audioPlatform: AUDIO_PLATFORMS.android })
    const ask = { serverId: SERVER_ID, tracks: [FIRST, ALAC], collection: albumOf }
    await useDownloads.getState().downloadTracks(ask)
    await untilSettled()
    expect(asked).toEqual([null, AUDIO_BITRATES.standard])
    expect(useDownloads.getState().entries[keyOf(ALAC.id)]).toMatchObject({
      kbps: AUDIO_BITRATES.standard,
      status: DOWNLOAD_STATUSES.done,
    })
    expect(files.has(`${trackFolder(ALAC.id)}/media.m4a`)).toBe(true)
    await useDownloads.getState().downloadTracks(ask)
    await untilSettled()
    expect(asked).toHaveLength(2)
  })

  it('downloads ALAC as its own file on an iPhone, which decodes it', async () => {
    const { asked } = await setUp()
    await useDownloads
      .getState()
      .downloadTracks({ serverId: SERVER_ID, tracks: [ALAC], collection: albumOf })
    await untilSettled()
    expect(asked).toEqual([null])
  })

  it('counts a track downloaded as AAC at its own bitrate against the storage limit', async () => {
    useWrenPrefs.setState({ storageLimitGb: 2 })
    await setUp({ audioPlatform: AUDIO_PLATFORMS.android })
    const long: Track = { ...ALAC, duration: LONG.duration }
    expect(
      await useDownloads
        .getState()
        .downloadTracks({ serverId: SERVER_ID, tracks: [long], collection: albumOf }),
    ).toEqual({ kind: DOWNLOAD_OUTCOMES.queued })
    await untilSettled()
  })

  it('reads back an ALAC file saved on Android as failed, and downloads it again as AAC', async () => {
    const saved = {
      ...savedEntry,
      mediaId: ALAC.id,
      kbps: null,
      track: ALAC,
      path: `${trackFolder(ALAC.id)}/media.m4a`,
    }
    const storage = await savedOf({ entries: { [keyOf(ALAC.id)]: saved } })
    const { files, asked } = await setUp({
      storage,
      onDisk: [saved.path],
      audioPlatform: AUDIO_PLATFORMS.android,
    })
    expect(useDownloads.getState().entries[keyOf(ALAC.id)]?.status).toBe(DOWNLOAD_STATUSES.failed)
    expect(files.has(saved.path)).toBe(false)
    await useDownloads
      .getState()
      .downloadTracks({ serverId: SERVER_ID, tracks: [ALAC], collection: albumOf })
    await untilSettled()
    expect(asked).toEqual([AUDIO_BITRATES.standard])
    expect(useDownloads.getState().entries[keyOf(ALAC.id)]?.status).toBe(DOWNLOAD_STATUSES.done)
  })
})
