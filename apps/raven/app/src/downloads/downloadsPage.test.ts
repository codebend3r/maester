import { downloadKeyOf } from '@raven/native/headless'
import { mediaItemFor } from '@raven/native/testing'
import { describe, expect, it } from 'bun:test'
import {
  ITEM_TYPES,
  LIBRARY_DOWNLOADS_SORTS,
  type LibraryDownloadsSort,
  QUEUE_SOURCE_KINDS,
  RESOLUTIONS,
} from '@raven/core'

import { DOWNLOAD_COPY } from '@/downloads/copy'
import {
  DOWNLOAD_KINDS,
  DOWNLOAD_STATES,
  DOWNLOAD_WAYS,
  type DownloadEntry,
  type DownloadGroup,
  type DownloadLibrary,
  GROUP_KINDS,
} from '@/downloads/downloadEntries'
import {
  FINISHED_KINDS,
  UNDERWAY_PHASES,
  downloadsPageOf,
  libraryDownloadsOf,
} from '@/downloads/downloadsPage'
import {
  DONE_STATUS,
  DOWNLOADS_SERVER_ID,
  SEASON_GROUP,
  SERIES_LIBRARY,
  VAULT_LIBRARY,
  downloadKeyFor,
  recordOf,
  trackEntryOf,
  videoEntryOf,
} from '@/test/downloadFixtures'
import { AIRBAG, OK_COMPUTER, PARANOID } from '@/test/musicServer'

describe('downloadsPageOf', () => {
  it('shows the space, the speed, those on their way, and the finished ones grouped, newest first', () => {
    const entries = recordOf([
      videoEntryOf({ id: 2, status: DONE_STATUS, order: 2 }),
      videoEntryOf({ id: 1, status: DONE_STATUS, order: 1 }),
      videoEntryOf({ id: 3, status: { state: DOWNLOAD_STATES.downloading } }),
      trackEntryOf({ track: PARANOID, addedAt: 5 }),
      trackEntryOf({ track: AIRBAG, addedAt: 5 }),
    ])
    const page = downloadsPageOf({
      entries,
      serverId: DOWNLOADS_SERVER_ID,
      isUnlocked: false,
      readings: { [downloadKeyFor(3)]: { bytes: 1_200_000_000, total: 4_000_000_000 } },
      samples: {
        [downloadKeyFor(3)]: { bytes: 1_200_000_000, at: 900, bytesPerSecond: 12_400_000 },
      },
      now: 1000,
      freeBytes: 123_400_000_000,
    })
    expect(page.available).toBe('123.4 GB available')
    expect(page.used).toBe('Downloads use 4.1 GB')
    expect(page.speed).toBe('12.4 MB/s')
    expect(page.underway).toEqual([
      {
        key: downloadKeyFor(3),
        title: 'Episode 3',
        line: 'S01E03',
        status: '30%',
        bytes: '1.2 GB of 4.0 GB',
        fraction: 0.3,
        speed: '12.4 MB/s',
        timeLeft: '4m left',
        name: 'Lucky',
        logoPath: null,
        artPath: null,
        isMusic: false,
        phase: UNDERWAY_PHASES.coming,
        isQueued: false,
      },
    ])
    const [album, season] = page.finished
    expect(album).toMatchObject({
      kind: FINISHED_KINDS.music,
      title: OK_COMPUTER.title,
      source: { kind: QUEUE_SOURCE_KINDS.album, id: OK_COMPUTER.id },
    })
    expect(album?.kind === FINISHED_KINDS.music && album.tracks.map(({ id }) => id)).toEqual([
      AIRBAG.id,
      PARANOID.id,
    ])
    expect(season).toMatchObject({
      kind: FINISHED_KINDS.video,
      title: 'Lucky · Season 1',
      line: '2 episodes · 4.0 GB',
      artPath: 'downloads/raven/1/art.jpg',
      resolution: RESOLUTIONS.p1080,
    })
    expect(album?.resolution).toBeNull()
    expect(season?.rows.map(({ mediaId }) => mediaId)).toEqual([1, 2])
    expect(page.finishedByLibrary).toEqual([
      { key: 'other', name: DOWNLOAD_COPY.otherLibrary, icon: null, groups: [album, season] },
    ])
  })

  it('names a season of specials in words', () => {
    const specials = videoEntryOf({
      id: 1,
      status: DONE_STATUS,
      group: { ...SEASON_GROUP, season: 0 },
    })
    expect(pageOf({ entries: [specials] }).finished[0]).toMatchObject({
      title: 'Lucky · Specials',
      season: 'Specials',
    })
  })

  type PageOfProps = { entries: readonly DownloadEntry[]; isUnlocked?: boolean }

  const pageOf = ({ entries, isUnlocked = false }: PageOfProps) =>
    downloadsPageOf({
      entries: recordOf(entries),
      serverId: DOWNLOADS_SERVER_ID,
      isUnlocked,
      readings: {},
      samples: {},
      now: 0,
      freeBytes: null,
    })

  it('lists the one coming in first, then the queue in its order, then what failed, each in its words', () => {
    const page = pageOf({
      entries: [
        videoEntryOf({
          id: 1,
          status: { state: DOWNLOAD_STATES.queued, preparing: null },
          place: 3,
        }),
        videoEntryOf({
          id: 2,
          status: { state: DOWNLOAD_STATES.queued, preparing: 0.42 },
          way: DOWNLOAD_WAYS.copy,
          place: 1,
        }),
        videoEntryOf({
          id: 3,
          status: { state: DOWNLOAD_STATES.queued, preparing: 1 },
          way: DOWNLOAD_WAYS.copy,
          place: 2,
        }),
        videoEntryOf({
          id: 4,
          status: { state: DOWNLOAD_STATES.failed, message: 'No.' },
          place: 0,
        }),
        videoEntryOf({
          id: 5,
          status: { state: DOWNLOAD_STATES.preparing, progress: 0.5 },
          place: 4,
        }),
      ],
    })
    expect(page.underway.map(({ title, status, isQueued }) => [title, status, isQueued])).toEqual([
      ['Episode 5', 'Converting on server 50%', false],
      ['Episode 2', 'Next · Converting on server 42%', true],
      ['Episode 3', 'Queued · Converted', true],
      ['Episode 1', 'Queued', true],
      ['Episode 4', 'No.', false],
    ])
  })

  it('groups the finished ones under their libraries by name, the library-less last under Other', () => {
    const films: DownloadLibrary = { id: 3, name: 'Films', icon: 'film', isLocked: false }
    const movie: DownloadGroup = {
      kind: GROUP_KINDS.movie,
      id: 30,
      title: 'Heat',
      season: null,
      library: films,
    }
    const page = pageOf({
      entries: [
        videoEntryOf({
          id: 1,
          status: DONE_STATUS,
          group: { ...SEASON_GROUP, library: SERIES_LIBRARY },
          addedAt: 3,
        }),
        videoEntryOf({ id: 30, status: DONE_STATUS, group: movie, addedAt: 2 }),
        trackEntryOf({ track: AIRBAG, addedAt: 1 }),
      ],
    })
    expect(
      page.finishedByLibrary.map(({ key, name, icon, groups }) => [
        key,
        name,
        icon,
        groups.map(({ title }) => title),
      ]),
    ).toEqual([
      ['library:3', 'Films', 'film', ['Heat']],
      ['library:7', 'Series', 'tv', ['Lucky · Season 1']],
      ['other', DOWNLOAD_COPY.otherLibrary, null, [OK_COMPUTER.title]],
    ])
  })

  it('says of the next in the queue whether it needs converting, and how far that is', () => {
    type NextOfProps = { way: DownloadEntry['way']; preparing: number | null }
    const nextOf = ({ way, preparing }: NextOfProps) =>
      pageOf({
        entries: [
          videoEntryOf({ id: 1, status: { state: DOWNLOAD_STATES.downloading } }),
          videoEntryOf({ id: 2, status: { state: DOWNLOAD_STATES.queued, preparing }, way }),
        ],
      }).underway[1]?.status
    const { copy, file } = DOWNLOAD_WAYS
    expect(nextOf({ way: file, preparing: null })).toBe('Ready next · No conversion needed')
    expect(nextOf({ way: copy, preparing: null })).toBe('Next · Needs conversion')
    expect(nextOf({ way: copy, preparing: 0.42 })).toBe('Next · Converting on server 42%')
    expect(nextOf({ way: copy, preparing: 1 })).toBe('Ready next · Converted')
  })

  describe('while something from a locked library comes in', () => {
    const vault = { ...SEASON_GROUP, title: 'Secret', library: VAULT_LIBRARY }
    const coming = videoEntryOf({
      id: 1,
      status: { state: DOWNLOAD_STATES.downloading },
      group: vault,
      addedAt: 5,
    })
    const entries = [
      coming,
      // Finished since that one was asked for, and long before it.
      videoEntryOf({
        id: 2,
        status: { state: DOWNLOAD_STATES.done, bytes: 1000 },
        group: vault,
        addedAt: 5,
      }),
      videoEntryOf({
        id: 3,
        status: { state: DOWNLOAD_STATES.done, bytes: 9000 },
        group: vault,
        addedAt: 1,
      }),
    ]
    const pageWith = (isUnlocked: boolean) =>
      downloadsPageOf({
        entries: recordOf(entries),
        serverId: DOWNLOADS_SERVER_ID,
        isUnlocked,
        readings: { [downloadKeyFor(1)]: { bytes: 260, total: 2000 } },
        samples: { [downloadKeyFor(1)]: { bytes: 260, at: 900, bytesPerSecond: 12_400_000 } },
        now: 1000,
        freeBytes: null,
      })

    it('says how far and how fast, and nothing of what it is', () => {
      const page = pageWith(false)
      expect(page.hidden).toBe('Downloads in progress · 42% · 12.4 MB/s')
      expect(page).toMatchObject({
        speed: null,
        underway: [],
        finished: [],
        used: 'Downloads use 0 B',
      })
      expect(JSON.stringify(page)).not.toContain('Secret')
      expect(JSON.stringify(page)).not.toContain('Episode')
    })

    it('shows everything, and no such line, once the PIN is in', () => {
      const page = pageWith(true)
      expect(page.hidden).toBeNull()
      expect(page.underway.map(({ title }) => title)).toEqual(['Episode 1'])
      expect(page.speed).toBe('12.4 MB/s')
    })

    it('says nothing once nothing hidden is on its way', () => {
      expect(pageOf({ entries: entries.slice(1) }).hidden).toBeNull()
    })
  })

  it("hides a locked library's downloads and their space until the unlock is held", () => {
    const entries = [
      videoEntryOf({
        id: 1,
        status: DONE_STATUS,
        group: { ...SEASON_GROUP, library: VAULT_LIBRARY },
      }),
      videoEntryOf({
        id: 2,
        status: { state: DOWNLOAD_STATES.queued, preparing: null },
        group: { ...SEASON_GROUP, library: VAULT_LIBRARY },
      }),
      videoEntryOf({
        id: 3,
        status: DONE_STATUS,
        group: { ...SEASON_GROUP, library: SERIES_LIBRARY },
      }),
    ]
    const locked = pageOf({ entries: entries })
    expect(locked.underway).toEqual([])
    expect(locked.finished.flatMap(({ rows }) => rows.map(({ mediaId }) => mediaId))).toEqual([3])
    expect(locked.used).toBe('Downloads use 2.0 GB')
    const open = pageOf({ entries: entries, isUnlocked: true })
    expect(open.underway.map(({ title }) => title)).toEqual(['Episode 2'])
    expect(open.finished.flatMap(({ rows }) => rows.map(({ mediaId }) => mediaId))).toEqual([1, 3])
  })

  it('leaves out another server, and says nothing of the space where the device cannot', () => {
    const elsewhere = { ...videoEntryOf({ id: 1, status: DONE_STATUS }), serverId: 'other' }
    const page = downloadsPageOf({
      entries: { [downloadKeyOf({ serverId: 'other', id: 1 })]: elsewhere },
      serverId: DOWNLOADS_SERVER_ID,
      isUnlocked: false,
      readings: {},
      samples: {},
      now: 0,
      freeBytes: null,
    })
    expect(page).toMatchObject({ available: null, speed: null, underway: [], finished: [] })
  })
})

describe('libraryDownloadsOf', () => {
  const SERIES_SEASON = { ...SEASON_GROUP, library: SERIES_LIBRARY }

  // A movie of the open library: 5 GB, asked for before the season.
  const MOVIE = videoEntryOf({
    id: 8,
    status: { state: DOWNLOAD_STATES.done, bytes: 5_000_000_000 },
    addedAt: 1,
    group: {
      kind: GROUP_KINDS.movie,
      id: 40,
      title: 'Ashfall Gate',
      season: null,
      library: SERIES_LIBRARY,
    },
  })

  const LISTED = [
    MOVIE,
    videoEntryOf({ id: 1, status: DONE_STATUS, addedAt: 9, group: SERIES_SEASON }),
    videoEntryOf({ id: 2, status: DONE_STATUS, addedAt: 9, group: SERIES_SEASON }),
    videoEntryOf({ id: 3, status: { state: DOWNLOAD_STATES.downloading }, group: SERIES_SEASON }),
    videoEntryOf({
      id: 4,
      status: { state: DOWNLOAD_STATES.failed, message: 'No.' },
      group: SERIES_SEASON,
    }),
  ]

  type ListedOfProps = {
    entries?: readonly DownloadEntry[]
    libraryId?: number
    isUnlocked?: boolean
    sort?: LibraryDownloadsSort
  }

  const listedOf = ({
    entries = LISTED,
    libraryId = SERIES_LIBRARY.id,
    isUnlocked = false,
    sort = LIBRARY_DOWNLOADS_SORTS.newest,
  }: ListedOfProps) =>
    libraryDownloadsOf({
      entries: recordOf(entries),
      serverId: DOWNLOADS_SERVER_ID,
      libraryId,
      isUnlocked,
      readings: { [downloadKeyFor(3)]: { bytes: 500_000_000, total: 2_000_000_000 } },
      samples: {},
      now: 0,
      sort,
    })

  it('counts every file of the library, and the bytes that are on the device', () => {
    const listed = listedOf({})
    expect(listed.count).toBe(5)
    expect(listed.bytes).toBe(9_500_000_000)
    expect(listed.underway.map(({ title }) => title)).toEqual(['Episode 3', 'Episode 4'])
  })

  it('calls a download next only when no other library has one queued before it', () => {
    const queued = { state: DOWNLOAD_STATES.queued, preparing: null }
    const elsewhere = videoEntryOf({ id: 9, status: queued, place: 1 })
    const mine = videoEntryOf({ id: 1, status: queued, place: 2, group: SERIES_SEASON })
    const statusIn = (entries: readonly DownloadEntry[]) =>
      listedOf({ entries }).underway.map(({ status }) => status)
    expect(statusIn([elsewhere, mine])).toEqual([DOWNLOAD_COPY.queued])
    expect(statusIn([mine])[0]).toStartWith(DOWNLOAD_COPY.readyNext)
  })

  it('lists the finished titles in the order picked', () => {
    const titlesBy = (sort: LibraryDownloadsSort) =>
      listedOf({ sort }).finished.map(({ title }) => title)
    expect(titlesBy(LIBRARY_DOWNLOADS_SORTS.newest)).toEqual(['Lucky · Season 1', 'Ashfall Gate'])
    expect(titlesBy(LIBRARY_DOWNLOADS_SORTS.title)).toEqual(['Ashfall Gate', 'Lucky · Season 1'])
    expect(titlesBy(LIBRARY_DOWNLOADS_SORTS.size)).toEqual(['Ashfall Gate', 'Lucky · Season 1'])
  })

  it('leaves out another library, another server and downloads filed under none', () => {
    const others = [
      videoEntryOf({ id: 5, status: DONE_STATUS }),
      videoEntryOf({
        id: 6,
        status: DONE_STATUS,
        group: { ...SEASON_GROUP, library: { ...SERIES_LIBRARY, id: 70 } },
      }),
      {
        ...videoEntryOf({ id: 7, status: DONE_STATUS, group: SERIES_SEASON }),
        serverId: 'other',
      },
    ]
    expect(listedOf({ entries: others })).toEqual({
      count: 0,
      bytes: 0,
      underway: [],
      finished: [],
    })
  })

  it("keeps a locked library's downloads until the PIN opens it", () => {
    const entries = [
      videoEntryOf({
        id: 1,
        status: DONE_STATUS,
        group: { ...SEASON_GROUP, library: VAULT_LIBRARY },
      }),
    ]
    const libraryId = VAULT_LIBRARY.id
    expect(listedOf({ entries, libraryId }).count).toBe(0)
    expect(listedOf({ entries, libraryId, isUnlocked: true }).count).toBe(1)
  })

  it("places an episode by its season and number, a track by its album's, and else by its line", () => {
    const matched: DownloadEntry = {
      ...videoEntryOf({ id: 1, status: DONE_STATUS, group: SERIES_SEASON }),
      kind: DOWNLOAD_KINDS.video,
      tracks: null,
      media: mediaItemFor({
        id: 1,
        item: {
          id: 90,
          type: ITEM_TYPES.episode,
          title: 'Mijo',
          year: null,
          season: 3,
          episode: 2,
          show: null,
          posterVersion: null,
          backdropVersion: null,
          ratings: [],
          released: null,
        },
      }),
    }
    const { finished } = downloadsPageOf({
      entries: recordOf([
        matched,
        videoEntryOf({ id: 2, status: DONE_STATUS, group: SERIES_SEASON }),
        trackEntryOf({ track: PARANOID, addedAt: 1 }),
      ]),
      serverId: DOWNLOADS_SERVER_ID,
      isUnlocked: false,
      readings: {},
      samples: {},
      now: 0,
      freeBytes: null,
    })
    expect(finished.flatMap(({ rows }) => rows.map(({ place }) => place)).toSorted()).toEqual([
      '2',
      'S01E02',
      'S3.E2',
    ])
  })
})
