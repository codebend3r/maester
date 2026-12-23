import {
  type Account,
  HTTP_METHODS,
  APP_CLIENT_CALLS,
  APP_OWNER_CALLS,
  IMAGE_SOURCES,
  ITEM_IMAGE_KINDS,
  type ItemImageOptions,
  type ApiClient,
  CREDIT_JOBS,
  DEFAULT_SAGA_BACKDROP,
  type EpisodeSummary,
  ITEM_TYPES,
  type ItemDetails,
  type ItemSummary,
  MATCH_STATES,
  RATING_KINDS,
  RATING_SOURCES,
  type MediaTracks,
  type SeasonSummary,
  createApiClient,
  isRecord,
  pathFor,
  type Saga,
  isUserRatingChange,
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
import { BEACON, STUDIOS, studioAnswer } from '@/test/studioServer'

type DetailsForProps = {
  summary: ItemSummary
  overrides: Partial<ItemDetails>
}

const detailsFor = ({ summary, overrides }: DetailsForProps): ItemDetails => ({
  ...summary,
  tmdbId: String(summary.id),
  imdbId: null,
  originalTitle: null,
  tagline: null,
  summary: null,
  contentRating: null,
  released: null,
  ended: null,
  runtime: null,
  studio: null,
  studios: [],
  genres: [],
  logoVersion: null,
  favourite: null,
  userRating: null,
  aiMatch: null,
  credits: [],
  reviews: [],
  versions: [],
  children: [],
  libraryPictures: [],
  ...overrides,
})

const BUSBOYS_SUMMARY = summaryFor({ id: 40, title: 'Busboys' })

// A movie stopped halfway: 50 minutes in, 50 left.
export const BUSBOYS_FILE = mediaItemFor({
  id: 20,
  libraryId: FILMS.id,
  title: 'Busboys',
  fileName: 'Busboys (2026).mkv',
  duration: 6000,
  position: 3000,
  match: MATCH_STATES.matched,
  item: BUSBOYS_SUMMARY,
})

export const BUSBOYS = detailsFor({
  summary: BUSBOYS_SUMMARY,
  overrides: {
    tagline: 'Every table has a story.',
    summary: 'Two busboys at a downtown steakhouse plan one last perfect shift.',
    contentRating: 'R',
    ratings: [
      { source: RATING_SOURCES.letterboxd, kind: RATING_KINDS.audience, value: 7.2, votes: null },
      { source: RATING_SOURCES.imdb, kind: RATING_KINDS.audience, value: 6.4, votes: 1200 },
    ],
    genres: ['Comedy', 'Drama'],
    credits: [
      {
        personId: 1,
        name: 'Mark Kimball',
        job: CREDIT_JOBS.cast,
        role: 'Rudy',
        photoVersion: 'k1',
      },
      { personId: 2, name: 'Ana Ortiz', job: CREDIT_JOBS.cast, role: 'Lena', photoVersion: null },
      {
        personId: 1,
        name: 'Mark Kimball',
        job: CREDIT_JOBS.director,
        role: 'Director',
        photoVersion: 'k1',
      },
    ],
    versions: [BUSBOYS_FILE],
    libraryPictures: [
      {
        libraryId: FILMS.id,
        posterVersion: BUSBOYS_SUMMARY.posterVersion,
        backdropVersion: BUSBOYS_SUMMARY.backdropVersion,
        logoVersion: null,
      },
    ],
  },
})

// What Edit images offers for Busboys in the films' library: TMDB's two posters, one in use, and a backdrop.
export const BUSBOYS_IMAGES: ItemImageOptions = {
  poster: [
    {
      source: IMAGE_SOURCES.tmdb,
      ref: '/busboys-en.jpg',
      width: 2000,
      height: 3000,
      language: 'en',
      current: true,
    },
    {
      source: IMAGE_SOURCES.tmdb,
      ref: '/busboys-plain.jpg',
      width: 1000,
      height: 1500,
      language: null,
      current: false,
    },
  ],
  backdrop: [
    {
      source: IMAGE_SOURCES.tmdb,
      ref: '/busboys-wide.jpg',
      width: 3840,
      height: 2160,
      language: null,
      current: true,
    },
  ],
  logo: [],
}

const SEVERANCE_SUMMARY = summaryFor({
  id: 4,
  type: ITEM_TYPES.show,
  title: 'Severance',
  year: 2022,
})
const SHOW = { id: SEVERANCE_SUMMARY.id, title: SEVERANCE_SUMMARY.title }

type SeasonForProps = { id: number; season: number }

const seasonFor = ({ id, season }: SeasonForProps): SeasonSummary => ({
  ...summaryFor({
    id,
    type: ITEM_TYPES.season,
    title: `Season ${season}`,
    year: 2022,
    show: SHOW,
    season,
    backdropVersion: null,
  }),
  type: ITEM_TYPES.season,
  episodeCount: 2,
  watchedCount: 0,
  runtime: null,
})

type EpisodeForProps = {
  id: number
  episode: number
  title: string
  fileId: number
}

const episodeFor = ({ id, episode, title, fileId }: EpisodeForProps): EpisodeSummary => {
  const summary = summaryFor({
    id,
    type: ITEM_TYPES.episode,
    title,
    year: 2022,
    show: SHOW,
    season: 1,
    episode,
    posterVersion: null,
    backdropVersion: null,
  })
  return {
    ...summary,
    type: ITEM_TYPES.episode,
    summary: null,
    released: '2022-02-18',
    runtime: 55,
    stillVersion: `s${id}`,
    watched: false,
    primary: mediaItemFor({
      id: fileId,
      libraryId: SERIES.id,
      title,
      fileName: `Severance - S01E0${episode} - ${title}.mkv`,
      duration: 3300,
      match: MATCH_STATES.matched,
      item: summary,
    }),
  }
}

const SEASON_ONE = seasonFor({ id: 5, season: 1 })
const SEASON_TWO = seasonFor({ id: 7, season: 2 })
export const GOOD_NEWS = episodeFor({
  id: 6,
  episode: 1,
  title: 'Good News About Hell',
  fileId: 12,
})
export const HALF_LOOP = episodeFor({ id: 8, episode: 2, title: 'Half Loop', fileId: 13 })

export const SEVERANCE = detailsFor({
  summary: SEVERANCE_SUMMARY,
  overrides: {
    summary: 'Mark leads a team of office workers whose memories have been split.',
    studio: 'Apple TV+',
    favourite: false,
    children: [SEASON_ONE, SEASON_TWO],
  },
})

export const SEVERANCE_ONE = detailsFor({
  summary: SEASON_ONE,
  overrides: { children: [GOOD_NEWS, HALF_LOOP] },
})

export const GOOD_NEWS_ABOUT_HELL = detailsFor({
  summary: GOOD_NEWS,
  overrides: {
    summary: 'Mark is promoted.',
    released: GOOD_NEWS.released,
    runtime: GOOD_NEWS.runtime,
    backdropVersion: GOOD_NEWS.stillVersion,
    versions: GOOD_NEWS.primary === null ? [] : [GOOD_NEWS.primary],
  },
})

const TRACKS: MediaTracks = { audio: [], subtitles: [], defaultAudio: null, frameRate: null }

const {
  getItem,
  listLibraries,
  nextEpisode,
  nextInSession,
  getTracks,
  listSagas,
  shuffleEpisodes,
  setWatched,
  setFavourite,
  setItemFavourite,
  setItemRating,
  getBinge,
  setBinge,
  getMe,
} = APP_CLIENT_CALLS

const { getItemImages, chooseItemImage } = APP_OWNER_CALLS

// The saga Busboys is part of, as the films' library lists it.
export const BUSBOYS_SAGA: Saga = {
  tmdbId: '505',
  name: 'Busboys Collection',
  backdrop: DEFAULT_SAGA_BACKDROP,
  media: [BUSBOYS_FILE],
}

const READS: Record<string, unknown> = {
  [listLibraries.path]: [FILMS, SERIES],
  [pathWithId({ path: getItem.path, id: BUSBOYS.id })]: BUSBOYS,
  [pathWithId({ path: getItem.path, id: SEVERANCE.id })]: SEVERANCE,
  [pathWithId({ path: getItem.path, id: SEVERANCE_ONE.id })]: SEVERANCE_ONE,
  [pathWithId({ path: getItem.path, id: GOOD_NEWS_ABOUT_HELL.id })]: GOOD_NEWS_ABOUT_HELL,
  [pathWithId({ path: nextEpisode.path, id: SEVERANCE.id })]: GOOD_NEWS.primary,
  [pathWithId({ path: nextInSession.path, id: 12 })]: HALF_LOOP.primary,
  [pathWithId({ path: getTracks.path, id: BUSBOYS_FILE.id })]: TRACKS,
  [pathWithId({ path: getTracks.path, id: 12 })]: TRACKS,
  [pathWithId({ path: listSagas.path, id: FILMS.id })]: [BUSBOYS_SAGA],
  [pathWithId({ path: getItemImages.path, id: BUSBOYS.id })]: BUSBOYS_IMAGES,
  [pathWithId({ path: shuffleEpisodes.path, id: SEVERANCE.id })]: [
    GOOD_NEWS.primary,
    HALF_LOOP.primary,
  ],
}

// Whether a favourite change asks for a favourite.
const isMarked = (body: unknown): boolean => isRecord(body) && body.favourite === true

// The answer of a write that sends nothing back, as `PUT /api/watched` does.
const NO_CONTENT: Answer = { status: STATUSES.noContent, body: null }

const WRITES: Record<string, (body: unknown) => Answer> = {
  [setWatched.path]: () => NO_CONTENT,
  [pathFor({
    path: chooseItemImage.path,
    params: { id: BUSBOYS.id, kind: ITEM_IMAGE_KINDS.poster },
  })]: () => ({
    status: STATUSES.ok,
    body: BUSBOYS,
  }),
  [pathWithId({ path: setFavourite.path, id: BUSBOYS_FILE.id })]: (body) => ({
    status: STATUSES.ok,
    body: { ...BUSBOYS_FILE, favourite: isMarked(body) },
  }),
  [pathWithId({ path: setItemFavourite.path, id: SEVERANCE.id })]: (body) => ({
    status: STATUSES.ok,
    body: { ...SEVERANCE, favourite: isMarked(body) },
  }),
  [pathWithId({ path: setItemRating.path, id: SEVERANCE.id })]: (body) => ({
    status: STATUSES.ok,
    body: { ...SEVERANCE, userRating: isUserRatingChange(body) ? body.rating : null },
  }),
}

type BingeAfterProps = {
  method: string
  path: string
  body: unknown
  ids: readonly number[]
}

// The binge list once a write adds Severance to it or takes it off; null for any other call.
const bingeAfter = ({ method, path, body, ids }: BingeAfterProps): readonly number[] | null => {
  const isSevering =
    method === HTTP_METHODS.put && path === pathWithId({ path: setBinge.path, id: SEVERANCE.id })
  if (!isSevering) return null
  const others = ids.filter((id) => id !== SEVERANCE.id)
  return isRecord(body) && body.binge === true ? [SEVERANCE.id, ...others] : others
}

type IsBingeCallProps = { method: string; path: string }

// Whether a call reads or writes the binge list, which the server answers with the list.
const isBingeCall = ({ method, path }: IsBingeCallProps): boolean =>
  (method === HTTP_METHODS.get && path === getBinge.path) ||
  (method === HTTP_METHODS.put && path === pathWithId({ path: setBinge.path, id: SEVERANCE.id }))

// Busboys as the server sends it once the studio behind it is known.
const BUSBOYS_BY_BEACON: ItemDetails = { ...BUSBOYS, studios: [BEACON] }

type AnswerForProps = {
  method: string
  path: string
  body: unknown
  hasStudio: boolean
}

// What the server answers `method` at `path` with, sent `body`.
const answerFor = ({ method, path, body, hasStudio }: AnswerForProps): Answer => {
  if (method !== HTTP_METHODS.get) return WRITES[path]?.(body) ?? NOT_FOUND
  const byBeacon = path === pathWithId({ path: getItem.path, id: BUSBOYS.id }) && hasStudio
  const read = byBeacon
    ? BUSBOYS_BY_BEACON
    : (READS[path] ?? studioAnswer({ path, lists: { every: STUDIOS, films: [] } }))
  return read === undefined ? NOT_FOUND : { status: STATUSES.ok, body: read }
}

const bodyOf = (body: string | undefined): unknown => (body === undefined ? null : JSON.parse(body))

// The path a request names, without its query: the session a next is asked for.
const pathOnly = (path: string): string => path.split('?')[0] ?? path

// Where a test keeps the account's binge list: what it holds now, and the list a write leaves.
type BingeList = { read: () => readonly number[]; write: (ids: readonly number[]) => void }

// A binge list of the server's own, empty as it opens.
const ownBingeList = (): BingeList => {
  let ids: readonly number[] = []
  return {
    read: () => ids,
    write: (next) => {
      ids = next
    },
  }
}

type ItemApiProps = {
  hear?: (request: HeardRequest) => void
  writes?: () => Promise<void>
  reads?: (path: string) => Promise<void>
  // The account's binge list, most recently added first, where the test keeps it across its screens' clients.
  binge?: BingeList
  // Who `GET /api/me` names as signed in; null answers it as a server that knows no one.
  account?: () => Account | null
  // Whether the studio behind Busboys is known, Beacon; not unless a test says.
  hasStudio?: () => boolean
}

/**
 * Busboys, Severance, its first season and that season's first episode, behind the app's
 * allowlist so an unlisted call fails the test. Every write is heard, and answered once
 * `writes` lets it through, and every read once `reads` lets its path through, so a test can
 * look at the screen while the server is still busy. The binge list is `binge`'s, and keeps what the
 * writes do to it.
 */
export const itemApi = ({
  hear = () => undefined,
  writes = async () => undefined,
  reads = async () => undefined,
  binge = ownBingeList(),
  account = () => null,
  hasStudio = () => false,
}: ItemApiProps = {}): ApiClient =>
  createApiClient({
    baseUrl: NAS.origin,
    fetch: allowlistedFetch({
      fetch: async (url, init = {}) => {
        const path = pathOnly(url.slice(NAS.origin.length))
        const method = init.method ?? HTTP_METHODS.get
        const sent = bodyOf(init.body)
        hear({ method, path, body: sent })
        await (method === HTTP_METHODS.get ? reads(path) : writes())
        binge.write(bingeAfter({ method, path, body: sent, ids: binge.read() }) ?? binge.read())
        const me = path === getMe.path ? account() : null
        if (me !== null) return responseOf({ status: STATUSES.ok, body: me })
        return responseOf(
          isBingeCall({ method, path })
            ? { status: STATUSES.ok, body: { ids: binge.read(), historyIds: [], hasSeenTip: true } }
            : answerFor({ method, path, body: sent, hasStudio: hasStudio() }),
        )
      },
    }),
  })
