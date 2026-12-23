import { BUG_REPORT_STATUSES } from '@/contract'
import { formatAirDate } from '@/itemFacts'
import type { CanPlay } from '@/playback'
import type {
  BugReport,
  EpisodeSummary,
  ItemDetails,
  ItemSummary,
  Library,
  MediaItem,
  PlaybackDiagnostics,
  Review,
  SeasonSummary,
  ShowEntry,
  Track,
} from '@/contract'

export const library = (overrides: Partial<Library> = {}): Library => ({
  id: 1,
  name: 'Movies',
  paths: ['/media/movies'],
  layouts: [{ path: '/media/movies', layout: 'flat', groups: 0 }],
  itemCount: 0,
  unmatchedCount: 0,
  createdAt: '2026-09-27T00:00:00.000Z',
  scan: {
    state: 'idle',
    kind: 'full',
    found: 0,
    processed: 0,
    startedAt: null,
    finishedAt: null,
    quickScannedAt: null,
    error: null,
  },
  settings: {
    saveProgress: true,
    inHero: true,
    sort: 'title',
    view: 'grid',
    groupBy: 'resolution',
    watchedPercent: 95,
    kind: 'other',
    ratingsSource: 'tmdb',
    autoRefresh: true,
    locked: false,
    folderLayout: 'auto',
    icon: null,
  },
  backdrop: null,
  ratingsRefresh: { state: 'idle', finishedAt: null },
  ...overrides,
})

export const mediaItem = (overrides: Partial<MediaItem> = {}): MediaItem => ({
  id: 1,
  libraryId: 1,
  title: 'Sample',
  fileName: 'Sample.mp4',
  folder: '',
  size: 1_000_000,
  container: 'mp4',
  duration: 120,
  width: 1920,
  height: 1080,
  videoCodec: 'h264',
  videoBitDepth: 8,
  hdr: false,
  isDolbyVisionOnly: false,
  dolbyVisionProfile: null,
  audioCodec: 'aac',
  audioChannels: 2,
  bitrate: 5_000_000,
  thumbnail: 'ready',
  thumbnailVersion: 1,
  position: 0,
  favourite: false,
  watched: false,
  addedAt: '2026-09-27T00:00:00.000Z',
  changedAt: '2026-09-27T00:00:00.000Z',
  match: 'off',
  year: null,
  edition: null,
  item: null,
  versions: 1,
  variant: null,
  card: null,
  album: null,
  ...overrides,
})

// When the fixture movie came out, and what a card says for it.
const RELEASED = '1999-03-31'
export const RELEASED_LABEL = formatAirDate(RELEASED) ?? ''

export const itemSummary = (overrides: Partial<ItemSummary> = {}): ItemSummary => ({
  id: 1,
  type: 'movie',
  title: 'The Matrix',
  year: 1999,
  show: null,
  season: null,
  episode: null,
  posterVersion: 'f89JxwBCi9N',
  backdropVersion: null,
  ratings: [{ source: 'tmdb', kind: 'audience', value: 8.2, votes: 26_000 }],
  released: RELEASED,
  ...overrides,
})

export const seasonSummary = (overrides: Partial<SeasonSummary> = {}): SeasonSummary => ({
  ...itemSummary({
    id: 5,
    title: 'Season 1',
    year: 2022,
    show: { id: 4, title: 'Severance' },
    season: 1,
    ratings: [],
  }),
  type: 'season',
  episodeCount: 9,
  watchedCount: 0,
  runtime: null,
  ...overrides,
})

export const episodeSummary = (overrides: Partial<EpisodeSummary> = {}): EpisodeSummary => ({
  ...itemSummary({
    id: 6,
    title: 'Half Loop',
    year: 2022,
    show: { id: 4, title: 'Severance' },
    season: 1,
    episode: 2,
    ratings: [],
  }),
  type: 'episode',
  summary: 'Mark and the team go to the break room.',
  released: '2022-02-18',
  runtime: 54,
  stillVersion: 'st1llVers10n',
  watched: false,
  primary: mediaItem({ id: 12, title: 'Severance - S01E02 - Half Loop', match: 'matched' }),
  ...overrides,
})

export const showEntry = (overrides: Partial<ShowEntry> = {}): ShowEntry => ({
  show: itemSummary({ id: 4, type: 'show', title: 'Severance', year: 2022 }),
  episodes: 9,
  seasons: 1,
  totalEpisodes: 9,
  libraryId: null,
  watchedEpisodes: 0,
  endedYear: null,
  addedAt: '2026-09-27T00:00:00.000Z',
  bitrate: 6_000_000,
  latestAired: null,
  next: mediaItem({
    id: 12,
    title: 'Severance - S01E02 - Half Loop',
    match: 'matched',
    item: itemSummary({
      id: 6,
      type: 'episode',
      title: 'Half Loop',
      year: 2022,
      show: { id: 4, title: 'Severance' },
      season: 1,
      episode: 2,
    }),
  }),
  ...overrides,
})

export const itemDetails = (overrides: Partial<ItemDetails> = {}): ItemDetails => ({
  ...itemSummary(),
  tmdbId: '603',
  imdbId: 'tt0133093',
  originalTitle: 'The Matrix',
  tagline: 'Welcome to the Real World.',
  summary: 'Set in the 22nd century, The Matrix tells the story of a computer hacker.',
  contentRating: 'R',
  released: RELEASED,
  ended: null,
  runtime: 136,
  studio: 'Warner Bros. Pictures',
  studios: [],
  genres: ['Action', 'Science Fiction'],
  backdropVersion: 'tlm8UkiQsit',
  logoVersion: null,
  favourite: null,
  userRating: null,
  aiMatch: null,
  reviews: [],
  credits: [
    { personId: 1, name: 'Keanu Reeves', job: 'cast', role: 'Neo', photoVersion: 'abc' },
    { personId: 2, name: 'Lana Wachowski', job: 'director', role: 'Director', photoVersion: null },
  ],
  versions: [mediaItem({ match: 'matched', year: 1999, item: itemSummary() })],
  children: [],
  libraryPictures: [],
  ...overrides,
})

/**
 * A stand-in for `canPlayType`: plays any MIME type whose container and
 * every listed codec appear in `supports`.
 */
const canPlayFrom =
  (supports: readonly string[]): CanPlay =>
  (mimeType) => {
    const [container = '', params = ''] = mimeType.split(';')
    const codecs = /codecs="([^"]*)"/.exec(params)?.[1]?.split(',') ?? []
    return (
      supports.includes(container.trim()) &&
      codecs.every((codec) => supports.includes(codec.trim()))
    )
  }

// What desktop Chrome on a Mac answered: Matroska and HEVC yes, Dolby and DTS audio no.
export const chromeLike = canPlayFrom([
  'video/mp4',
  'video/webm',
  'video/x-matroska',
  'avc1.640028',
  'avc1.6E0028',
  'hvc1.1.6.L150.B0',
  'hvc1.2.4.L153.B0',
  'vp09.00.51.08',
  'vp09.02.51.10',
  'av01.0.08M.08',
  'av01.0.12M.10',
  'mp4a.40.2',
  'mp4a.6B',
  'opus',
  'flac',
  'vorbis',
])

// Safari: no Matroska at all, but Dolby audio is fine.
export const safariLike = canPlayFrom([
  'video/mp4',
  'avc1.640028',
  'hvc1.1.6.L150.B0',
  'hvc1.2.4.L153.B0',
  'mp4a.40.2',
  'ac-3',
  'ec-3',
])

export const review = (overrides: Partial<Review> = {}): Review => ({
  id: 1,
  author: 'A TMDB member',
  avatarVersion: null,
  rating: 8,
  content: 'A fine film, if a little long.',
  url: 'https://www.themoviedb.org/review/abc',
  writtenAt: '2026-10-01T12:00:00.000Z',
  ...overrides,
})

export const playbackDiagnostics = (
  overrides: Partial<PlaybackDiagnostics> = {},
): PlaybackDiagnostics => ({
  title: 'Busboys (2026)',
  problems: ["The MKV container isn't supported here."],
  media: {
    id: 7,
    libraryId: 2,
    fileName: 'Busboys (2026) 1080p WEBRip.mkv',
    container: 'mkv',
    size: 1_609_721_462,
    duration: 5812.768,
    width: 1920,
    height: 1038,
    videoCodec: 'hevc',
    videoBitDepth: 10,
    hdr: false,
    audioCodec: 'aac',
    audioChannels: 6,
    bitrate: 2_215_000,
  },
  tracks: { audio: null, subtitle: null, audioCount: null, subtitleCount: null },
  playback: {
    modes: [],
    attempts: [],
    isForced: false,
    steppedDown: null,
    settings: null,
  },
  position: { resumeAt: 0, failedAt: null },
  support: { play: [], stream: [], hasMediaSource: true, hasManagedMediaSource: false },
  origin: null,
  isProbingOrigins: false,
  device: {
    userAgent: 'Mozilla/5.0 (Macintosh) Safari/605.1.15',
    brands: null,
    isMobile: null,
    platform: null,
    language: 'en-GB',
    languages: ['en-GB'],
    screen: { width: 1512, height: 982 },
    viewport: { width: 1512, height: 860 },
    pixelRatio: 2,
    cores: 10,
    memory: null,
    connection: null,
    isOnline: true,
    timeZone: 'Europe/London',
  },
  app: { version: '0.7.0', page: 'https://raven.example.com/watch/7' },
  reportedAt: '2026-10-20T12:00:00.000Z',
  ...overrides,
})

export const bugReport = (overrides: Partial<BugReport> = {}): BugReport => ({
  id: 1,
  status: BUG_REPORT_STATUSES.new,
  createdAt: '2026-10-20T12:00:00.000Z',
  reporter: { accountId: 'local', email: null },
  title: 'Busboys (2026)',
  summary: "The MKV container isn't supported here.",
  mediaId: 7,
  archivedAt: null,
  diagnostics: playbackDiagnostics(),
  ...overrides,
})

export const track = (overrides: Partial<Track> = {}): Track => ({
  id: 101,
  libraryId: 3,
  albumId: 7,
  title: 'Airbag',
  disc: 1,
  number: 1,
  duration: 200,
  artists: [{ id: 1, name: 'Radiohead' }],
  container: 'flac',
  codec: 'flac',
  bitrate: 900000,
  sampleRate: 44100,
  bitDepth: 16,
  isLossless: true,
  mbid: null,
  addedAt: '2026-01-01T00:00:00Z',
  album: { title: 'OK Computer', coverVersion: 'v1' },
  gain: { track: null, album: null, trackPeak: null, albumPeak: null },
  ...overrides,
})
