import { describe, expect, it } from 'bun:test'
import {
  DOWNLOAD_KINDS,
  DOWNLOAD_STATUS_KINDS,
  type DownloadView,
  LIBRARY_DOWNLOADS_SORTS,
} from '@raven/core'
import {
  downloadsOfLibrary,
  libraryDownloadsOf,
  titleLineOf,
} from '@/downloads/LibraryDownloads/downloadedTitles'
import { GB, SERVER_ID, viewOf } from '@/test/desktop'

const READY = { kind: DOWNLOAD_STATUS_KINDS.ready } as const
const LIBRARY = { id: 4, name: '4K', isPrivate: false }

type EpisodeProps = { season: number; episode: number; overrides?: Partial<DownloadView> }

const episodeOf = ({ season, episode, overrides = {} }: EpisodeProps) =>
  viewOf({
    downloadId: `0a000000-0000-4000-8000-0000000${season}000${episode}`,
    label: `S0${season}E0${episode} Coasts`,
    group: {
      kind: DOWNLOAD_KINDS.season,
      key: 'show:4',
      title: 'Severance',
      order: season * 10_000 + episode,
    },
    status: READY,
    size: GB,
    library: LIBRARY,
    ...overrides,
  })

const DUNE = viewOf({
  downloadId: '0a000000-0000-4000-8000-00000000d00e',
  label: 'Dune',
  group: { kind: DOWNLOAD_KINDS.movie, key: 'movie:41', title: 'Dune', order: 0 },
  status: READY,
  size: 3 * GB,
  library: LIBRARY,
})

describe('downloadsOfLibrary', () => {
  it("keeps the library's own, and none another server's library with the same id sent", () => {
    const elsewhere = viewOf({ library: LIBRARY, fromServerId: SERVER_ID })
    const downloads = [
      DUNE,
      elsewhere,
      viewOf({ library: { id: 5, name: 'Kids', isPrivate: false } }),
    ]
    expect(downloadsOfLibrary({ downloads, libraryId: 4, serverId: null })).toEqual([DUNE])
    expect(downloadsOfLibrary({ downloads, libraryId: 4, serverId: SERVER_ID })).toEqual([
      elsewhere,
    ])
  })
})

describe('libraryDownloadsOf', () => {
  it('sets what is on its way apart, and gives each season of a show its own title', () => {
    const coming = episodeOf({
      season: 2,
      episode: 2,
      overrides: { status: { kind: DOWNLOAD_STATUS_KINDS.downloading, bytes: 1 } },
    })
    const downloads = [
      episodeOf({ season: 1, episode: 1 }),
      episodeOf({ season: 2, episode: 1 }),
      coming,
      DUNE,
    ]
    const { underway, titles } = libraryDownloadsOf({
      downloads,
      sort: LIBRARY_DOWNLOADS_SORTS.title,
    })
    expect(underway).toEqual([coming])
    expect(titles.map(({ group, season }) => [group.title, season])).toEqual([
      ['Dune', null],
      ['Severance', 1],
      ['Severance', 2],
    ])
  })

  it('lists the one coming in first, then the queue, then the failures', () => {
    const statuses = [
      { kind: DOWNLOAD_STATUS_KINDS.failed, message: 'The disk is full', bytes: 0 },
      { kind: DOWNLOAD_STATUS_KINDS.queued },
      { kind: DOWNLOAD_STATUS_KINDS.downloading, bytes: 1 },
    ] as const
    const { underway } = libraryDownloadsOf({
      downloads: statuses.map((status, index) =>
        episodeOf({ season: 1, episode: index + 1, overrides: { status } }),
      ),
      sort: LIBRARY_DOWNLOADS_SORTS.newest,
    })
    expect(underway.map(({ status }) => status.kind)).toEqual([
      DOWNLOAD_STATUS_KINDS.downloading,
      DOWNLOAD_STATUS_KINDS.queued,
      DOWNLOAD_STATUS_KINDS.failed,
    ])
  })

  it('puts the title that takes the most room first when sorted by size', () => {
    const { titles } = libraryDownloadsOf({
      downloads: [episodeOf({ season: 1, episode: 1 }), DUNE],
      sort: LIBRARY_DOWNLOADS_SORTS.size,
    })
    expect(titles.map(({ group }) => group.title)).toEqual(['Dune', 'Severance'])
  })
})

describe('titleLineOf', () => {
  it('counts a season by its episodes and their room', () => {
    const [title] = libraryDownloadsOf({
      downloads: [episodeOf({ season: 3, episode: 1 }), episodeOf({ season: 3, episode: 2 })],
      sort: LIBRARY_DOWNLOADS_SORTS.newest,
    }).titles
    expect(title && titleLineOf(title)).toMatch(/^Season 3 · 2 episodes · /)
  })
})
