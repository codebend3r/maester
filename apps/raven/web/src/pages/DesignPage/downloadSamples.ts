import {
  DOWNLOAD_ARTWORK_KINDS,
  DOWNLOAD_KINDS,
  DOWNLOAD_STATUS_KINDS,
  type DownloadView,
} from '@raven/core'
import type { DownloadedTitle } from '@/downloads/LibraryDownloads/downloadedTitles'

const GB = 1_000_000_000
const UHD_PIXELS = 3840 * 2160
const SINCE = '2026-12-01T00:00:00.000Z'

type SampleOfProps = Pick<DownloadView, 'downloadId' | 'label' | 'group' | 'size' | 'status'>

// A made-up download with no picture, so its card shows its letter.
const sampleOf = (download: SampleOfProps): DownloadView => ({
  ...download,
  serverId: '',
  fromServerId: null,
  serverName: '',
  shouldAutoDelete: false,
  watched: null,
  deletesAt: null,
  isLocked: false,
  artwork: { kind: DOWNLOAD_ARTWORK_KINDS.none },
  pictures: { art: null, logo: null },
  library: null,
  facts: {
    year: 2026,
    score: null,
    bitrate: null,
    pixels: UHD_PIXELS,
    addedAt: SINCE,
    changedAt: SINCE,
  },
  createdAt: Date.parse(SINCE),
  track: null,
})

const READY = { kind: DOWNLOAD_STATUS_KINDS.ready } as const

type EpisodeOfProps = { season: number; episode: number; name: string }

// The place of an episode of the sample show, as core orders a show's downloads.
const groupOf = ({ season, episode }: EpisodeOfProps): DownloadView['group'] => ({
  kind: DOWNLOAD_KINDS.season,
  key: 'show:-1',
  title: 'Saltwater',
  order: season * 10_000 + episode,
})

const labelOf = ({ season, episode, name }: EpisodeOfProps): string =>
  `S${String(season).padStart(2, '0')}E${String(episode).padStart(2, '0')} ${name}`

const COMING = { season: 1, episode: 1, name: 'Coasts' } as const

export const SAMPLE_UNDERWAY: DownloadView = sampleOf({
  downloadId: 'underway',
  label: labelOf(COMING),
  group: groupOf(COMING),
  size: 12.2 * GB,
  status: { kind: DOWNLOAD_STATUS_KINDS.downloading, bytes: 5.1 * GB },
})

const MOVIE_NAME = 'Marrow (2026)'

const MOVIE_GROUP = {
  kind: DOWNLOAD_KINDS.movie,
  key: 'movie:-1',
  title: MOVIE_NAME,
  order: 0,
} as const

export const SAMPLE_DOWNLOADED_MOVIE: DownloadedTitle = {
  key: MOVIE_GROUP.key,
  group: MOVIE_GROUP,
  season: null,
  views: [
    sampleOf({
      downloadId: 'movie',
      label: MOVIE_NAME,
      group: MOVIE_GROUP,
      size: 41 * GB,
      status: READY,
    }),
  ],
}

const EPISODES = [
  { season: 3, episode: 1, name: 'Low tide' },
  { season: 3, episode: 2, name: 'The long way round' },
  { season: 3, episode: 3, name: 'Harbour lights' },
] as const

export const SAMPLE_DOWNLOADED_EPISODES = EPISODES.map((place) => ({
  place,
  name: place.name,
  view: sampleOf({
    downloadId: `episode-${place.episode}`,
    label: labelOf(place),
    group: groupOf(place),
    size: (9 + place.episode / 10) * GB,
    status: READY,
  }),
}))

export const SAMPLE_DOWNLOADED_SEASON: DownloadedTitle = {
  key: 'show:-1:3',
  group: groupOf(EPISODES[0]),
  season: 3,
  views: SAMPLE_DOWNLOADED_EPISODES.map(({ view }) => view),
}
