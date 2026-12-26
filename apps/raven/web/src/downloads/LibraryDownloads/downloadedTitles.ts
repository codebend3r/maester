import {
  DOWNLOAD_KINDS,
  DOWNLOAD_STATUS_KINDS,
  type DownloadKind,
  type DownloadView,
  downloadedEpisodeOf,
  formatBytes,
  type LibraryDownloadsSort,
  seasonLabel,
  sortDownloadedTitles,
} from '@raven/core'
import { bytesOnDisk } from '@/downloads/bytesOnDisk'
import { type Grouped, groupsOf } from '@/downloads/DownloadsPage/groups'
import { COMMON_COPY } from '@/lib/copy'

type DownloadsOfLibraryProps = {
  downloads: readonly DownloadView[]
  libraryId: number
  // The server the page reads, null for the home one: a library's id names it on that server alone.
  serverId: string | null
}

// The downloads that came from one library of the server in use.
export const downloadsOfLibrary = ({
  downloads,
  libraryId,
  serverId,
}: DownloadsOfLibraryProps): DownloadView[] =>
  downloads.filter(
    ({ library, fromServerId }) => (library?.id ?? null) === libraryId && fromServerId === serverId,
  )

// A title's finished downloads under one head: a season's, an album's, a saga's, or a movie's one.
export type DownloadedTitle = Grouped & {
  key: string
  // Its season's number, 0 for the specials; null for what is no season.
  season: number | null
}

const isReady = ({ status }: DownloadView): boolean => status.kind === DOWNLOAD_STATUS_KINDS.ready

const seasonOf = (view: DownloadView): number | null => downloadedEpisodeOf(view)?.season ?? null

// A show's downloads as its seasons, in order, and any other title's as they are.
const seasonsOf = ({ group, views }: Grouped): DownloadedTitle[] =>
  [...new Set(views.map(seasonOf))].map((season) => ({
    key: `${group.key}:${season ?? ''}`,
    group,
    season,
    views: views.filter((view) => seasonOf(view) === season),
  }))

export const bytesOf = (views: readonly DownloadView[]): number =>
  views.reduce((sum, view) => sum + bytesOnDisk(view), 0)

type LibraryDownloadsOfProps = { downloads: readonly DownloadView[]; sort: LibraryDownloadsSort }

export type LibraryDownloads = {
  // Those on their way, the one coming in first, then the queue and the paused, then the failed; each in the host's order.
  underway: DownloadView[]
  titles: DownloadedTitle[]
}

// Where each status stands among those on their way: the one coming in, the queue, then the failures.
const UNDERWAY_RANKS = {
  [DOWNLOAD_STATUS_KINDS.downloading]: 0,
  [DOWNLOAD_STATUS_KINDS.paused]: 1,
  [DOWNLOAD_STATUS_KINDS.queued]: 1,
  [DOWNLOAD_STATUS_KINDS.failed]: 2,
  [DOWNLOAD_STATUS_KINDS.ready]: 3,
} as const satisfies Record<DownloadView['status']['kind'], number>

const underwayRankOf = ({ status }: DownloadView): number => UNDERWAY_RANKS[status.kind]

// A library's downloads as its Downloads section lists them: what is still to come, then the titles in `sort`'s order.
export const libraryDownloadsOf = ({
  downloads,
  sort,
}: LibraryDownloadsOfProps): LibraryDownloads => ({
  underway: downloads
    .filter((view) => !isReady(view))
    .toSorted((a, b) => underwayRankOf(a) - underwayRankOf(b)),
  titles: sortDownloadedTitles({
    titles: groupsOf(downloads.filter(isReady)).flatMap(seasonsOf),
    sort,
    factsOf: ({ group, season, views }) => ({
      title: season === null ? group.title : `${group.title} ${season}`,
      size: bytesOf(views),
      newestAt: Math.max(...views.map(({ createdAt }) => createdAt)),
    }),
  }),
})

// What a title's files are counted as.
const COUNT_WORDS = {
  [DOWNLOAD_KINDS.movie]: COMMON_COPY.movies,
  [DOWNLOAD_KINDS.saga]: COMMON_COPY.movies,
  [DOWNLOAD_KINDS.episode]: COMMON_COPY.episodes,
  [DOWNLOAD_KINDS.season]: COMMON_COPY.episodes,
  [DOWNLOAD_KINDS.show]: COMMON_COPY.episodes,
  [DOWNLOAD_KINDS.album]: COMMON_COPY.tracks,
  [DOWNLOAD_KINDS.playlist]: COMMON_COPY.tracks,
} as const satisfies Record<DownloadKind, (n: number) => string>

// The line under a title's name: "Season 3 · 10 episodes · 95.5 GB", or "41 GB" for a movie.
export const titleLineOf = ({ group, season, views }: DownloadedTitle): string =>
  [
    season === null ? null : seasonLabel(season),
    // A movie's name carries its year, and it is one file.
    group.kind === DOWNLOAD_KINDS.movie ? null : COUNT_WORDS[group.kind](views.length),
    formatBytes(bytesOf(views)),
  ]
    .filter((part) => part !== null)
    .join(COMMON_COPY.separator)
