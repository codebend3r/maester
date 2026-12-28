import {
  HTTP_METHODS,
  APP_CLIENT_CALLS,
  type ApiClient,
  CONTAINERS,
  DEFAULT_PLAYBACK_SETTINGS,
  DIRECT_PLAYS,
  ENCODER_KINDS,
  HLS_COPY_AUDIO_CODECS,
  MARKER_KINDS,
  MARKER_SOURCES,
  MATCH_STATES,
  type MediaMarkers,
  type VideoFrames,
  type MediaTracks,
  type PlaybackSettings,
  SUBTITLE_SOURCES,
  VIDEO_CODECS,
  createApiClient,
} from '@raven/core'
import { allowlistedFetch } from '@raven/native/headless'
import {
  type Answer,
  type HeardRequest,
  NOT_FOUND,
  STATUSES,
  pathWithId,
  responseOf,
  mediaItemFor,
  summaryFor,
} from '@raven/native/testing'

import { FILMS, NAS, SERIES } from '@/test/homeServer'
import { BUSBOYS, GOOD_NEWS, GOOD_NEWS_ABOUT_HELL, HALF_LOOP, SEVERANCE } from '@/test/itemServer'
import { SUBTITLE_CODECS } from '@/test/subtitleCodecs'

// The film library, which counts a video watched at 90%.
const WATCHED_AT_90 = { ...FILMS, settings: { ...FILMS.settings, watchedPercent: 90 } }

// An MP4 an iPhone plays as it is, stopped 50 minutes into its 100.
export const BUSBOYS_MP4 = mediaItemFor({
  id: 20,
  libraryId: FILMS.id,
  title: 'Busboys',
  fileName: 'Busboys (2026).mp4',
  container: CONTAINERS.mp4,
  videoCodec: VIDEO_CODECS.h264,
  videoBitDepth: 8,
  audioCodec: HLS_COPY_AUDIO_CODECS.aac,
  audioChannels: 2,
  duration: 6000,
  position: 3000,
  match: MATCH_STATES.matched,
  item: summaryFor({ id: 40, title: 'Busboys' }),
})

// The same film as an MP4 with no subtitles, which every Apple device plays as it is.
export const BUSBOYS_UNSUBTITLED = { ...BUSBOYS_MP4, id: 21, fileName: 'Busboys (2026) Plain.mp4' }

// The MP4's English text track.
const SUBTITLE_ID = 'embedded-0'

const TRACKS: MediaTracks = {
  audio: [
    {
      index: 0,
      codec: HLS_COPY_AUDIO_CODECS.aac,
      channels: 2,
      language: 'en',
      title: null,
      default: true,
    },
  ],
  subtitles: [
    {
      id: SUBTITLE_ID,
      source: SUBTITLE_SOURCES.embedded,
      codec: SUBTITLE_CODECS.movText,
      language: 'en',
      title: null,
      default: false,
      forced: false,
      hearingImpaired: false,
      supported: true,
    },
  ],
  defaultAudio: 0,
  frameRate: 24,
}

const UNSUBTITLED_TRACKS: MediaTracks = { ...TRACKS, subtitles: [] }

// The film as an MP4 with no subtitles and two audio tracks.
export const BUSBOYS_DUAL = { ...BUSBOYS_MP4, id: 22, fileName: 'Busboys (2026) Dual.mp4' }

// The film with a Blu-ray picture track beside its text one: Japanese PGS.
export const BUSBOYS_PICTURES = { ...BUSBOYS_MP4, id: 25, fileName: 'Busboys (2026) Pictures.mkv' }

// The film as a phone records one held upright, taller than it is wide.
export const BUSBOYS_VERTICAL = {
  ...BUSBOYS_MP4,
  id: 26,
  fileName: 'Busboys (2026) Vertical.mp4',
  width: 1080,
  height: 1920,
}

// The picture track's language, as the picker names it.
export const PICTURE_LANGUAGE = 'Japanese'

const PICTURE_TRACKS: MediaTracks = {
  ...TRACKS,
  subtitles: [
    ...TRACKS.subtitles,
    {
      id: 'embedded-1',
      source: SUBTITLE_SOURCES.embedded,
      codec: SUBTITLE_CODECS.pgs,
      language: 'ja',
      title: null,
      default: false,
      forced: false,
      hearingImpaired: false,
      supported: false,
    },
  ],
}

// Severance's first episode as an MP4 an Android TV plays as it is, never started.
export const GOOD_NEWS_MP4 = mediaItemFor({
  ...BUSBOYS_UNSUBTITLED,
  id: 23,
  libraryId: SERIES.id,
  title: GOOD_NEWS_ABOUT_HELL.title,
  fileName: 'Severance - S01E01 - Good News About Hell.mp4',
  duration: 3300,
  position: 0,
  item: GOOD_NEWS.primary?.item ?? null,
})

// The episode after it, which the server names as the show's next in turn.
export const HALF_LOOP_MP4 = mediaItemFor({
  ...GOOD_NEWS_MP4,
  id: 24,
  title: HALF_LOOP.title,
  fileName: 'Severance - S01E02 - Half Loop.mp4',
  item: HALF_LOOP.primary?.item ?? null,
})

// The dual MP4's second audio track, a Japanese commentary.
export const DUAL_COMMENTARY = {
  index: 1,
  codec: HLS_COPY_AUDIO_CODECS.aac,
  channels: 2,
  language: 'ja',
  title: 'Commentary',
  default: false,
} as const satisfies MediaTracks['audio'][number]

const DUAL_TRACKS: MediaTracks = {
  ...UNSUBTITLED_TRACKS,
  audio: [...UNSUBTITLED_TRACKS.audio, DUAL_COMMENTARY],
}

const TRACK_PARAM = ':trackId'

// The embedded track's one cue, from ten seconds in to twenty.
export const CUE_TEXT = 'The tide is turning.'
const VTT = ['WEBVTT', '', '00:00:10.000 --> 00:00:20.000', CUE_TEXT, ''].join('\n')

// A route's path for the MP4.
const busboysPath = (path: string): string => pathWithId({ path, id: BUSBOYS_MP4.id })

// Each file the server holds, with its tracks.
const FILES = [
  { media: BUSBOYS_MP4, tracks: TRACKS },
  { media: BUSBOYS_UNSUBTITLED, tracks: UNSUBTITLED_TRACKS },
  { media: BUSBOYS_DUAL, tracks: DUAL_TRACKS },
  { media: BUSBOYS_PICTURES, tracks: PICTURE_TRACKS },
  { media: BUSBOYS_VERTICAL, tracks: UNSUBTITLED_TRACKS },
  { media: GOOD_NEWS_MP4, tracks: UNSUBTITLED_TRACKS },
  { media: HALF_LOOP_MP4, tracks: UNSUBTITLED_TRACKS },
] as const

const {
  getItem,
  getMedia,
  getMediaTicket,
  getTracks,
  getPlaybackSettings,
  getMarkers,
  getVideoFrames,
  getMediaOrigins,
  listLibraries,
  nextInSession,
  recordPlay,
  saveProgress,
  subtitles,
} = APP_CLIENT_CALLS

type FilePathsProps = { path: string }

// A route's path for each file.
const filePaths = ({ path }: FilePathsProps): string[] =>
  FILES.map(({ media }) => pathWithId({ path, id: media.id }))

// Good News About Hell's intro, which Skip intro jumps past: from 0:30 to 1:30.
export const GOOD_NEWS_INTRO = {
  kind: MARKER_KINDS.intro,
  start: 30,
  end: 90,
  source: MARKER_SOURCES.chapter,
  confidence: 1,
} as const satisfies MediaMarkers['intro']

const GOOD_NEWS_MARKERS: MediaMarkers = { intro: GOOD_NEWS_INTRO, credits: null, chapters: [] }

// The film with two audio tracks has three chapters, the second alone with a title of its own.
export const DUAL_CHAPTERS = [
  { start: 0, end: 60, title: null },
  { start: 60, end: 300, title: 'The Depot' },
  { start: 300, end: 600, title: null },
] as const satisfies MediaMarkers['chapters']

const DUAL_MARKERS: MediaMarkers = { intro: null, credits: null, chapters: [...DUAL_CHAPTERS] }

// The film with two audio tracks has every frame of its strip made, one every ten seconds; no other video has any.
export const DUAL_FRAMES: VideoFrames = {
  version: '1700000000000',
  interval: 10,
  count: 600,
  step: 1,
  isDone: true,
}

const READS: Record<string, unknown> = {
  [pathWithId({ path: getVideoFrames.path, id: BUSBOYS_DUAL.id })]: DUAL_FRAMES,
  ...Object.fromEntries(
    FILES.flatMap(({ media, tracks }) => [
      [pathWithId({ path: getMedia.path, id: media.id }), media],
      [pathWithId({ path: getTracks.path, id: media.id }), tracks],
    ]),
  ),
  [pathWithId({ path: getItem.path, id: BUSBOYS.id })]: BUSBOYS,
  [pathWithId({ path: getItem.path, id: GOOD_NEWS_ABOUT_HELL.id })]: GOOD_NEWS_ABOUT_HELL,
  [pathWithId({ path: getItem.path, id: HALF_LOOP.id })]: HALF_LOOP,
  [pathWithId({ path: getItem.path, id: SEVERANCE.id })]: SEVERANCE,
  [pathWithId({ path: nextInSession.path, id: GOOD_NEWS_MP4.id })]: HALF_LOOP_MP4,
  [pathWithId({ path: getMarkers.path, id: GOOD_NEWS_MP4.id })]: GOOD_NEWS_MARKERS,
  [pathWithId({ path: getMarkers.path, id: BUSBOYS_DUAL.id })]: DUAL_MARKERS,
  [pathWithId({ path: nextInSession.path, id: HALF_LOOP_MP4.id })]: null,
  [getMediaOrigins.path]: { origins: [] },
  [listLibraries.path]: [WATCHED_AT_90, SERIES],
  [busboysPath(subtitles.path).replace(TRACK_PARAM, SUBTITLE_ID)]: VTT,
}

const WRITES: ReadonlySet<string> = new Set([
  ...filePaths({ path: saveProgress.path }),
  ...filePaths({ path: recordPlay.path }),
])

const TICKETS: ReadonlySet<string> = new Set(filePaths({ path: getMediaTicket.path }))

const bodyOf = (body: string | undefined): unknown => (body === undefined ? null : JSON.parse(body))

// The path a request names, without its query.
const pathOnly = (path: string): string => path.split('?')[0] ?? path

type PlayerApiProps = {
  hear: (request: HeardRequest) => void
  ticketStatus?: number
  directPlay?: PlaybackSettings['directPlay']
}

/**
 * Busboys, as an MP4 with a text track, one without and one with two audio tracks, and its page,
 * on a server that lists no media origin, behind the app's allowlist so an unlisted call fails
 * the test. Its ticket route answers `ticketStatus`: 200 hands out a ticket, 423 says the library
 * is locked. Its playback settings send the original file as `directPlay` says. Progress and
 * plays are taken with no answer, and every request is heard.
 */
export const playerApi = ({
  hear,
  ticketStatus = STATUSES.ok,
  directPlay = DIRECT_PLAYS.auto,
}: PlayerApiProps): ApiClient => {
  type AnswerForProps = { method: string; path: string }

  const answerFor = ({ method, path }: AnswerForProps): Answer => {
    if (method !== HTTP_METHODS.get) {
      return WRITES.has(path) ? { status: STATUSES.noContent, body: null } : NOT_FOUND
    }
    if (path === getPlaybackSettings.path) {
      return {
        status: STATUSES.ok,
        body: {
          settings: { ...DEFAULT_PLAYBACK_SETTINGS, directPlay },
          effective: { encoder: ENCODER_KINDS.software, tonemapAvailable: false },
        },
      }
    }
    if (TICKETS.has(path)) {
      return ticketStatus === STATUSES.ok
        ? { status: ticketStatus, body: { ticket: 'tkt.player', expiresAt: 0 } }
        : { status: ticketStatus, body: { message: 'This library is locked.' } }
    }
    const read = READS[path]
    return read === undefined ? NOT_FOUND : { status: STATUSES.ok, body: read }
  }
  return createApiClient({
    baseUrl: NAS.origin,
    fetch: allowlistedFetch({
      fetch: async (url, init = {}) => {
        const path = url.slice(NAS.origin.length)
        const method = init.method ?? HTTP_METHODS.get
        hear({ method, path, body: bodyOf(init.body) })
        return responseOf(answerFor({ method, path: pathOnly(path) }))
      },
    }),
  })
}
