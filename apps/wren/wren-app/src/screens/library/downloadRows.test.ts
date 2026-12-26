import { downloadKeyOf } from '@raven/native/headless'
import { describe, expect, it } from 'bun:test'
import {
  ALBUM_TYPES,
  AUDIO_BITRATES,
  AUDIO_CODECS,
  type AlbumSummary,
  MATCH_STATES,
  type PlaylistSummary,
  type Track,
  formatBytes,
} from '@raven/core'

import { COUNTS_COPY, KIT_COPY, LIBRARY_PAGE_COPY } from '@raven/wren'
import {
  DOWNLOAD_STATUSES,
  type DownloadEntry,
  type DownloadsValues,
} from '@/downloads/downloadEntries'
import { allTracksOf, downloadRowsOf, downloadsSummaryOf } from '@/screens/library/downloadRows'

const SERVER_ID = 'raven'

const ALBUM: AlbumSummary = {
  id: 7,
  libraryId: 5,
  title: 'Morning Chorus',
  sortTitle: 'Morning Chorus',
  year: 2026,
  releaseDate: null,
  type: ALBUM_TYPES.album,
  artists: [{ id: 1, name: 'The Fixture Birds' }],
  isCompilation: false,
  trackCount: 3,
  duration: 60,
  coverVersion: 'v1',
  match: MATCH_STATES.matched,
  addedAt: '2026-10-01T00:00:00Z',
}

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

type TrackForProps = { id: number; number: number }

const trackFor = ({ id, number }: TrackForProps): Track => ({
  id,
  libraryId: 5,
  albumId: ALBUM.id,
  title: `Track ${id}`,
  disc: 1,
  number,
  duration: 20,
  artists: ALBUM.artists,
  container: 'flac',
  codec: AUDIO_CODECS.flac,
  bitrate: 900_000,
  sampleRate: 44_100,
  bitDepth: 16,
  isLossless: true,
  mbid: null,
  addedAt: ALBUM.addedAt,
  album: { title: ALBUM.title, coverVersion: ALBUM.coverVersion },
  gain: { track: null, album: null, trackPeak: null, albumPeak: null },
})

const FIRST = trackFor({ id: 31, number: 1 })
const SECOND = trackFor({ id: 32, number: 2 })

type EntryForProps = { track: Track; serverId?: string }

const entryFor = ({ track, serverId = SERVER_ID }: EntryForProps) =>
  [
    downloadKeyOf({ serverId, id: track.id }),
    {
      mediaId: track.id,
      serverId,
      kbps: AUDIO_BITRATES.standard,
      bytes: 1_000_000,
      path: `downloads/${serverId}/${track.id}/media.m4a`,
      coverPath: `downloads/${serverId}/${track.id}/cover.jpg`,
      track,
      album: ALBUM,
      status: DOWNLOAD_STATUSES.done,
      queueStamp: 1,
    } satisfies DownloadEntry,
  ] as const

const ENTRIES = Object.fromEntries([
  entryFor({ track: FIRST }),
  entryFor({ track: SECOND }),
  entryFor({ track: trackFor({ id: 40, number: 3 }), serverId: 'another' }),
])

const PLAYLISTS = {
  [downloadKeyOf({ serverId: SERVER_ID, id: PLAYLIST.id })]: {
    serverId: SERVER_ID,
    playlist: PLAYLIST,
    mediaIds: [SECOND.id],
  },
}

describe('downloadRowsOf', () => {
  it('lists the albums, then the playlists, each with what it holds and takes', () => {
    const rows = downloadRowsOf({
      entries: ENTRIES,
      playlists: PLAYLISTS,
      serverId: SERVER_ID,
      uriOf: (path) => `file:///${path}`,
    })
    expect(rows.map(({ title }) => title)).toEqual([ALBUM.title, PLAYLIST.name])
    const [album, playlist] = rows
    expect(album?.line).toBe(
      KIT_COPY.facts(['The Fixture Birds', COUNTS_COPY.partOf({ done: 2, total: 3 })]),
    )
    expect(album?.bytes).toBe(2_000_000)
    expect(album?.artworkUri).toBe(`file:///downloads/${SERVER_ID}/31/cover.jpg`)
    expect(playlist?.tracks).toEqual([SECOND])
    expect(playlist?.bytes).toBe(1_000_000)
    expect(allTracksOf(rows)).toEqual([FIRST, SECOND])
  })
})

type SummaryOfProps = Pick<DownloadsValues, 'entries' | 'playlists'>

type EntryChange = Partial<DownloadEntry>

describe('downloadsSummaryOf', () => {
  const summaryOf = ({ entries, playlists }: SummaryOfProps) =>
    downloadsSummaryOf({ entries, playlists, serverId: SERVER_ID })

  // `ENTRIES` with a third track of its album on its way.
  const THIRD = trackFor({ id: 33, number: 3 })
  const [thirdKey, third] = entryFor({ track: THIRD })
  const onItsWay = (entry: EntryChange) => ({
    ...ENTRIES,
    [thirdKey]: { ...third, bytes: 0, status: DOWNLOAD_STATUSES.downloading, ...entry },
  })

  it("counts this server's albums, playlists and bytes alone, as Downloads lists them", () => {
    const summary = summaryOf({ entries: ENTRIES, playlists: PLAYLISTS })
    const rows = downloadRowsOf({
      entries: ENTRIES,
      playlists: PLAYLISTS,
      serverId: SERVER_ID,
      uriOf: (path) => path,
    })
    expect(summary).toEqual({
      albums: 1,
      count: rows.length,
      isDownloading: false,
      isEmpty: false,
      line: KIT_COPY.facts(['1 album', '1 playlist', formatBytes(2_000_000)]),
    })
  })

  it('says None yet with nothing downloaded, and while every download has failed', () => {
    const NONE = {
      albums: 0,
      count: 0,
      isDownloading: false,
      isEmpty: true,
      line: LIBRARY_PAGE_COPY.noneYet,
    }
    expect(summaryOf({ entries: {}, playlists: {} })).toEqual(NONE)
    const failed = { [thirdKey]: { ...third, bytes: 0, status: DOWNLOAD_STATUSES.failed } }
    expect(summaryOf({ entries: failed, playlists: {} })).toEqual(NONE)
  })

  it('counts an album once however many of its tracks are on their way', () => {
    const [firstKey, first] = entryFor({ track: FIRST })
    const entries = {
      [firstKey]: { ...first, bytes: 0, status: DOWNLOAD_STATUSES.queued },
      [thirdKey]: { ...third, bytes: 0, status: DOWNLOAD_STATUSES.downloading },
    }
    expect(summaryOf({ entries, playlists: {} })).toEqual({
      albums: 0,
      count: 0,
      isDownloading: true,
      isEmpty: false,
      line: LIBRARY_PAGE_COPY.downloading(1),
    })
  })

  it('adds what is downloading after what is downloaded', () => {
    expect(summaryOf({ entries: onItsWay({}), playlists: {} }).line).toBe(
      KIT_COPY.facts(['1 album', formatBytes(2_000_000), LIBRARY_PAGE_COPY.downloading(1)]),
    )
  })

  it('counts a playlist on its way, and both holders of a track they share', () => {
    const listed = {
      [downloadKeyOf({ serverId: SERVER_ID, id: PLAYLIST.id })]: {
        serverId: SERVER_ID,
        playlist: PLAYLIST,
        mediaIds: [THIRD.id],
      },
    }
    const lineOf = (entry: EntryChange) =>
      summaryOf({ entries: onItsWay(entry), playlists: listed }).line
    expect(lineOf({ album: null })).toContain(LIBRARY_PAGE_COPY.downloading(1))
    expect(lineOf({})).toContain(LIBRARY_PAGE_COPY.downloading(2))
  })

  it("leaves out another server's download on its way", () => {
    const entries = onItsWay({ serverId: 'another' })
    expect(summaryOf({ entries, playlists: {} }).isDownloading).toBe(false)
  })
})
