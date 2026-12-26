import {
  CREDIT_JOBS,
  type Credit,
  ITEM_TYPES,
  MATCH_STATES,
  RATING_KINDS,
  RATING_SOURCES,
  SCAN_KINDS,
  SCAN_STATES,
  THUMBNAIL_STATES,
  type ItemSummary,
  type MediaItem,
  type Rating,
  type Review,
  type ScanStatus,
  type ShowEntry,
} from '@raven/core'

/**
 * Made-up videos for the design page. Negative ids never match a real
 * video, and no thumbnail is ready, so nothing here loads from the server.
 */
const sample = (overrides: Partial<MediaItem> & Pick<MediaItem, 'id' | 'title'>): MediaItem => ({
  libraryId: -1,
  watched: false,
  fileName: `${overrides.title}.mkv`,
  folder: '',
  size: 4_200_000_000,
  container: 'mkv',
  duration: 6120,
  width: 1920,
  height: 1080,
  videoCodec: 'hevc',
  videoBitDepth: 10,
  hdr: false,
  isDolbyVisionOnly: false,
  dolbyVisionProfile: null,
  audioCodec: 'aac',
  audioChannels: 6,
  bitrate: 5_400_000,
  thumbnail: THUMBNAIL_STATES.pending,
  thumbnailVersion: 0,
  position: 0,
  favourite: false,
  addedAt: '2026-10-02T12:00:00.000Z',
  changedAt: '2026-10-02T12:00:00.000Z',
  match: MATCH_STATES.off,
  year: null,
  edition: null,
  item: null,
  versions: 1,
  variant: null,
  card: null,
  album: null,
  ...overrides,
})

// The one shown on its own: 4K HDR, a favourite, partly watched.
export const FEATURED_SAMPLE: MediaItem = sample({
  id: -1,
  title: 'Weirwood at Night',
  width: 3840,
  height: 2160,
  hdr: true,
  isDolbyVisionOnly: false,
  dolbyVisionProfile: null,
  size: 28_400_000_000,
  bitrate: 38_200_000,
  position: 2400,
  favourite: true,
  folder: 'Nature/2026',
})

export const SAMPLE_MEDIA: MediaItem[] = [
  FEATURED_SAMPLE,
  sample({ id: -2, title: 'The Long Winter', videoCodec: 'h264', videoBitDepth: 8 }),
  sample({
    id: -3,
    title: 'Ravens of the North',
    width: 1280,
    height: 720,
    videoCodec: 'av1',
    size: 820_000_000,
    bitrate: 1_900_000,
    duration: 2580,
    addedAt: '2026-09-14T09:00:00.000Z',
  }),
  sample({
    id: -4,
    title: 'An Old Tape',
    container: 'avi',
    width: 720,
    height: 480,
    videoCodec: 'mpeg4',
    videoBitDepth: 8,
    audioCodec: 'mp3',
    audioChannels: 2,
    size: 700_000_000,
    bitrate: 1_100_000,
    duration: 5400,
    addedAt: '2026-09-01T09:00:00.000Z',
  }),
  sample({
    id: -5,
    title: 'Still Probing',
    duration: null,
    width: null,
    height: null,
    videoCodec: null,
    videoBitDepth: null,
    audioCodec: null,
    audioChannels: null,
    bitrate: null,
  }),
]

export const SAMPLE_SCANS: Array<{ label: string; scan: ScanStatus; expected: number }> = [
  {
    label: 'Looking',
    expected: 1240,
    scan: {
      state: SCAN_STATES.walking,
      kind: SCAN_KINDS.full,
      found: 530,
      processed: 0,
      startedAt: '2026-10-09T12:00:00.000Z',
      finishedAt: null,
      quickScannedAt: null,
      error: null,
    },
  },
  {
    label: 'Scanning',
    expected: 1240,
    scan: {
      state: SCAN_STATES.indexing,
      kind: SCAN_KINDS.full,
      found: 1240,
      processed: 812,
      startedAt: '2026-10-09T12:00:00.000Z',
      finishedAt: null,
      quickScannedAt: null,
      error: null,
    },
  },
  {
    label: 'Done',
    expected: 1240,
    scan: {
      state: SCAN_STATES.idle,
      kind: SCAN_KINDS.full,
      found: 1240,
      processed: 1240,
      startedAt: '2026-10-09T12:00:00.000Z',
      finishedAt: new Date(Date.now() - 2 * 3_600_000).toISOString(),
      quickScannedAt: new Date(Date.now() - 4 * 60_000).toISOString(),
      error: null,
    },
  },
  {
    label: 'Failed',
    expected: 0,
    scan: {
      state: SCAN_STATES.idle,
      kind: SCAN_KINDS.full,
      found: 0,
      processed: 0,
      startedAt: '2026-10-09T12:00:00.000Z',
      finishedAt: '2026-10-09T12:00:01.000Z',
      quickScannedAt: null,
      error: 'Could not read /media/movies.',
    },
  },
]

// A made-up movie for the poster and page specimens; no poster, so nothing loads.
const sampleMovie = (
  overrides: Partial<ItemSummary> & Pick<ItemSummary, 'id' | 'title'>,
): ItemSummary => ({
  type: ITEM_TYPES.movie,
  year: 2026,
  show: null,
  season: null,
  episode: null,
  posterVersion: null,
  backdropVersion: null,
  ratings: [],
  released: null,
  ...overrides,
})

// A Movies library's cards: matched, kept twice, and one nothing matched.
export const SAMPLE_MOVIES: MediaItem[] = [
  sample({
    id: -11,
    title: 'Weirwood at Night',
    year: 2026,
    match: MATCH_STATES.matched,
    item: sampleMovie({ id: -11, title: 'Weirwood at Night' }),
    position: 2400,
    favourite: true,
  }),
  sample({
    id: -12,
    title: 'The Long Winter',
    year: 2019,
    match: MATCH_STATES.matched,
    item: sampleMovie({ id: -12, title: 'The Long Winter', year: 2019 }),
    versions: 2,
  }),
  sample({ id: -13, title: 'Ravens of the North', year: 2024, match: 'unmatched' }),
]

// A TV library's cards: one still airing with an episode to watch next, one ended and all watched.
export const SAMPLE_SHOWS: ShowEntry[] = [
  {
    show: {
      ...sampleMovie({ id: -21, title: 'The Long Winter' }),
      type: ITEM_TYPES.show,
      year: 2019,
    },
    episodes: 18,
    latestAired: null,
    seasons: undefined,
    totalEpisodes: undefined,
    libraryId: null,
    watchedEpisodes: 0,
    endedYear: null,
    addedAt: '2026-10-02T12:00:00.000Z',
    bitrate: 9_800_000,
    next: sample({
      id: -22,
      title: 'The Long Winter - S02E03 - Thaw',
      match: MATCH_STATES.matched,
      item: {
        ...sampleMovie({ id: -23, title: 'Thaw' }),
        type: ITEM_TYPES.episode,
        show: { id: -21, title: 'The Long Winter' },
        season: 2,
        episode: 3,
      },
    }),
  },
  {
    show: {
      ...sampleMovie({ id: -24, title: 'Ravens of the North' }),
      type: ITEM_TYPES.show,
      year: 2014,
    },
    episodes: 10,
    latestAired: null,
    seasons: undefined,
    totalEpisodes: undefined,
    libraryId: null,
    watchedEpisodes: 0,
    endedYear: 2016,
    addedAt: '2026-09-14T09:00:00.000Z',
    bitrate: 4_200_000,
    next: null,
  },
]

// Every source at once: Letterboxd, IMDb, a green Metacritic square and TMDB.
export const SAMPLE_RATINGS: Rating[] = [
  { source: RATING_SOURCES.letterboxd, kind: RATING_KINDS.audience, value: 9.1, votes: null },
  { source: RATING_SOURCES.imdb, kind: RATING_KINDS.audience, value: 8.1, votes: null },
  { source: RATING_SOURCES.metacritic, kind: RATING_KINDS.critic, value: 7.4, votes: null },
  { source: RATING_SOURCES.tmdb, kind: RATING_KINDS.audience, value: 7.8, votes: 1840 },
]

type SampleRequestCard = { name: string; released: string; ratings: readonly Rating[] }

// Requests' cards with no scores, for a title still to come, then one, two, three and all four.
export const SAMPLE_REQUEST_CARDS: readonly SampleRequestCard[] = [
  { name: 'The Long Winter', released: '2099-01-16', ratings: [] },
  { name: 'Marrow', released: '2026-12-18', ratings: SAMPLE_RATINGS.slice(2, 3) },
  { name: 'Saltwater', released: '2026-12-11', ratings: SAMPLE_RATINGS.slice(0, 2) },
  { name: 'A Quiet Engine: Part One', released: '2026-12-04', ratings: SAMPLE_RATINGS.slice(1) },
  { name: 'Nightjar', released: '2026-11-21', ratings: SAMPLE_RATINGS },
]

// The same marks at low scores: a short Letterboxd bar, and Metacritic's yellow.
export const SAMPLE_RATINGS_LOW: Rating[] = [
  { source: RATING_SOURCES.letterboxd, kind: RATING_KINDS.audience, value: 3.8, votes: null },
  { source: RATING_SOURCES.metacritic, kind: RATING_KINDS.critic, value: 5.2, votes: null },
]

// Metacritic's red.
export const SAMPLE_RATINGS_RED: Rating[] = [
  { source: RATING_SOURCES.metacritic, kind: RATING_KINDS.critic, value: 2.9, votes: null },
]

export const SAMPLE_REVIEWS: Review[] = [
  {
    id: -1,
    author: 'A Patient Viewer',
    avatarVersion: null,
    rating: 8,
    content:
      'Slow to start, and all the better for it. By the time the night sets in you know every path through the wood, and the last act uses every one of them.',
    url: 'https://www.themoviedb.org/',
    writtenAt: new Date(Date.now() - 6 * 3600 * 1000).toISOString(),
  },
  {
    id: -2,
    author: 'Rook',
    avatarVersion: null,
    rating: 5,
    content: 'Handsome, and hollow. A tagline looking for a film.',
    url: 'https://www.themoviedb.org/',
    writtenAt: new Date(Date.now() - 40 * 24 * 3600 * 1000).toISOString(),
  },
]

export const SAMPLE_CREDITS: Credit[] = [
  {
    personId: -1,
    name: 'Arya Hollow',
    job: CREDIT_JOBS.cast,
    role: 'The Watcher',
    photoVersion: null,
  },
  { personId: -2, name: 'Bran Stone', job: CREDIT_JOBS.cast, role: 'Old Nan', photoVersion: null },
  {
    personId: -3,
    name: 'Mark Kimball',
    job: CREDIT_JOBS.cast,
    role: 'Ferryman',
    photoVersion: null,
  },
  {
    personId: -3,
    name: 'Mark Kimball',
    job: CREDIT_JOBS.director,
    role: 'Director',
    photoVersion: null,
  },
  {
    personId: -4,
    name: 'Jeyne Pool',
    job: CREDIT_JOBS.writer,
    role: 'Screenplay',
    photoVersion: null,
  },
  {
    personId: -5,
    name: 'Osha Vale',
    job: CREDIT_JOBS.producer,
    role: 'Producer',
    photoVersion: null,
  },
]

// The text types of `<input>` the forms specimen shows.
const TEXT_INPUT_TYPES = {
  text: 'text',
  search: 'search',
  email: 'email',
  password: 'password',
  number: 'number',
  url: 'url',
  date: 'date',
  time: 'time',
} as const

type SampleTextInput = {
  type: (typeof TEXT_INPUT_TYPES)[keyof typeof TEXT_INPUT_TYPES]
  label: string
  placeholder?: string
  value?: string
}

// A field of each text type, as the forms specimen lays them out.
export const SAMPLE_TEXT_INPUTS: readonly SampleTextInput[] = [
  { type: TEXT_INPUT_TYPES.text, label: 'Text', placeholder: 'Movies' },
  { type: TEXT_INPUT_TYPES.search, label: 'Search', placeholder: 'Search Movies' },
  { type: TEXT_INPUT_TYPES.email, label: 'Email', placeholder: 'you@example.com' },
  { type: TEXT_INPUT_TYPES.password, label: 'Password', value: 'hunter2hunter2' },
  { type: TEXT_INPUT_TYPES.number, label: 'Number', value: '24' },
  { type: TEXT_INPUT_TYPES.url, label: 'URL', placeholder: 'http://nas:8484' },
  { type: TEXT_INPUT_TYPES.date, label: 'Date', value: '2026-10-09' },
  { type: TEXT_INPUT_TYPES.time, label: 'Time', value: '20:30' },
]
