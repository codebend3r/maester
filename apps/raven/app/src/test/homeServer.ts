import {
  APP_CLIENT_CALLS,
  type ApiClient,
  FOLDER_LAYOUTS,
  HOME_SHELF_TYPES,
  LIBRARY_VIEWS,
  MEDIA_GROUPINGS,
  MEDIA_SORTS,
  PATH_LAYOUTS,
  RATING_SOURCES,
  RATINGS_REFRESH_STATES,
  SCAN_KINDS,
  SCAN_STATES,
  SHELF_ORDERS,
  SHELF_ORDER_PARAM,
  type Hero,
  type Home,
  ITEM_TYPES,
  type ItemDetails,
  LIBRARY_KINDS,
  type Library,
  type LibraryKind,
  createApiClient,
} from '@raven/core'
import type { AppServer } from '@raven/native/headless'
import {
  NOT_FOUND,
  STATUSES,
  pathWithId,
  responseOf,
  mediaItemFor,
  summaryFor,
} from '@raven/native/testing'

export const NAS: AppServer = {
  id: '0f8fad5b-d9cb-469f-a165-70867728950e',
  name: 'nas:8080',
  origin: 'http://nas:8080',
  addedAt: 1,
}

type LibraryForProps = { id: number; name: string; kind: LibraryKind }

const libraryFor = ({ id, name, kind }: LibraryForProps) =>
  ({
    id,
    name,
    paths: [`/media/${name}`],
    layouts: [{ path: `/media/${name}`, layout: PATH_LAYOUTS.flat, groups: 0 }],
    itemCount: 2,
    unmatchedCount: 0,
    createdAt: '2026-10-16T00:00:00.000Z',
    scan: {
      state: SCAN_STATES.idle,
      kind: SCAN_KINDS.full,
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
      sort: MEDIA_SORTS.title,
      view: LIBRARY_VIEWS.grid,
      groupBy: MEDIA_GROUPINGS.resolution,
      watchedPercent: 95,
      kind,
      ratingsSource: RATING_SOURCES.tmdb,
      autoRefresh: true,
      locked: false,
      folderLayout: FOLDER_LAYOUTS.auto,
      icon: null,
    },
    backdrop: null,
    ratingsRefresh: { state: RATINGS_REFRESH_STATES.idle, finishedAt: null },
  }) satisfies Library

export const FILMS = libraryFor({ id: 1, name: 'Films', kind: LIBRARY_KINDS.movies })
export const SERIES = libraryFor({ id: 2, name: 'Series', kind: LIBRARY_KINDS.shows })

export const BUSBOYS = mediaItemFor({
  id: 20,
  libraryId: FILMS.id,
  title: 'Busboys',
  duration: 6000,
  position: 1500,
  item: summaryFor({ id: 40, title: 'Busboys' }),
})

export const NIGHT_TRAIN = mediaItemFor({
  id: 21,
  libraryId: FILMS.id,
  title: 'Night Train',
  item: summaryFor({ id: 41, title: 'Night Train', year: 2025 }),
})

const SEVERANCE_SUMMARY = summaryFor({
  id: 4,
  type: ITEM_TYPES.show,
  title: 'Severance',
  year: 2022,
})

// The show on Home's Series shelf, as its page answers: no favourite, and a season with nothing watched.
export const SEVERANCE_PAGE: ItemDetails = {
  ...SEVERANCE_SUMMARY,
  tmdbId: '4',
  imdbId: null,
  originalTitle: null,
  tagline: null,
  summary: 'Mark leads a team of office workers whose memories have been split.',
  contentRating: null,
  released: null,
  ended: null,
  runtime: null,
  studio: null,
  studios: [],
  genres: [],
  logoVersion: null,
  favourite: false,
  userRating: null,
  aiMatch: null,
  credits: [],
  reviews: [],
  versions: [],
  children: [
    {
      ...summaryFor({
        id: 5,
        type: ITEM_TYPES.season,
        title: 'Season 1',
        year: 2022,
        show: { id: 4, title: 'Severance' },
        season: 1,
      }),
      type: ITEM_TYPES.season,
      episodeCount: 9,
      watchedCount: 0,
      runtime: null,
    },
  ],
  libraryPictures: [],
}

// Continue watching with one movie, then a Films shelf of two and a Series shelf of one show.
export const HOME: Home = {
  inProgress: [{ media: BUSBOYS, poster: BUSBOYS.item }],
  shelves: [
    { libraryId: FILMS.id, type: HOME_SHELF_TYPES.media, media: [BUSBOYS, NIGHT_TRAIN] },
    {
      libraryId: SERIES.id,
      type: HOME_SHELF_TYPES.shows,
      shows: [
        {
          show: SEVERANCE_SUMMARY,
          episodes: 9,
          latestAired: null,
          seasons: 1,
          totalEpisodes: 9,
          libraryId: null,
          watchedEpisodes: 0,
          endedYear: null,
          addedAt: '2026-10-16T00:00:00.000Z',
          bitrate: null,
          next: null,
        },
      ],
    },
  ],
}

// The hero a test hands Home: a film with its line, then a show with nothing left to watch.
export const HERO: Hero = [
  {
    libraryId: FILMS.id,
    type: HOME_SHELF_TYPES.media,
    media: NIGHT_TRAIN,
    line: 'A train runs all night.',
  },
  {
    libraryId: SERIES.id,
    type: HOME_SHELF_TYPES.shows,
    entry: {
      show: summaryFor({ id: 5, type: ITEM_TYPES.show, title: 'Pluribus', year: 2025 }),
      episodes: 9,
      latestAired: null,
      seasons: 1,
      totalEpisodes: 9,
      libraryId: null,
      watchedEpisodes: 9,
      endedYear: null,
      addedAt: '2026-10-16T00:00:00.000Z',
      bitrate: null,
      next: null,
    },
    line: null,
  },
]

// A second server, whose Home is one series and nothing in progress.
export const OTHER: AppServer = {
  id: '5d3c2b1a-0f9e-4d8c-b7a6-958473625140',
  name: 'other:8484',
  origin: 'http://other:8484',
  addedAt: 2,
}

const OTHER_SHOWS = libraryFor({ id: 7, name: 'Cartoons', kind: LIBRARY_KINDS.shows })

const OTHER_HOME: Home = {
  inProgress: [],
  shelves: [{ libraryId: OTHER_SHOWS.id, type: HOME_SHELF_TYPES.shows, shows: [] }],
}

// A third server, whose first shelf is empty and whose second is the Films shelf.
export const SPARSE: AppServer = {
  id: '9a8b7c6d-5e4f-4a3b-9c2d-1e0f9a8b7c6d',
  name: 'sparse:8484',
  origin: 'http://sparse:8484',
  addedAt: 3,
}

const SPARSE_HOME: Home = {
  inProgress: [],
  shelves: [
    { libraryId: OTHER_SHOWS.id, type: HOME_SHELF_TYPES.shows, shows: [] },
    ...HOME.shelves.slice(0, 1),
  ],
}

// A fourth server, with more libraries than a screen holds shelves for.
export const SHELVED: AppServer = {
  id: '3c4d5e6f-7a8b-4c9d-8e0f-1a2b3c4d5e6f',
  name: 'shelved:8484',
  origin: 'http://shelved:8484',
  addedAt: 4,
}

// Its libraries, named in order from `Shelf 1`.
export const SHELVED_LIBRARIES = Array.from({ length: 8 }, (_, index) =>
  libraryFor({ id: 20 + index, name: `Shelf ${index + 1}`, kind: LIBRARY_KINDS.movies }),
)

const SHELVED_HOME: Home = {
  inProgress: HOME.inProgress,
  shelves: SHELVED_LIBRARIES.map(({ id }) => ({
    libraryId: id,
    type: HOME_SHELF_TYPES.media,
    media: [],
  })),
}

// Home by its newest releases: the Films shelf the other way round.
const RELEASED_HOME: Home = {
  ...HOME,
  shelves: HOME.shelves.map((shelf) =>
    shelf.type === HOME_SHELF_TYPES.media ? { ...shelf, media: shelf.media.toReversed() } : shelf,
  ),
}

type HomeAnswersProps = { origin: string; home: Home; released?: Home }

/**
 * What a server answers for its Home, read a part at a time: what is in progress, and each
 * library's shelf in either order (by its newest releases, `released`'s shelf where given).
 */
const homeAnswersOf = ({
  origin,
  home,
  released = home,
}: HomeAnswersProps): Record<string, unknown> => ({
  [`${origin}${APP_CLIENT_CALLS.getHomeInProgress.path}`]: home.inProgress,
  ...Object.fromEntries(
    home.shelves.flatMap((shelf) => {
      const path = `${origin}${pathWithId({ path: APP_CLIENT_CALLS.getHomeRow.path, id: shelf.libraryId })}`
      const turned = released.shelves.find(({ libraryId }) => libraryId === shelf.libraryId)
      return [
        [`${path}?${SHELF_ORDER_PARAM}=${SHELF_ORDERS.added}`, shelf],
        [`${path}?${SHELF_ORDER_PARAM}=${SHELF_ORDERS.released}`, turned ?? shelf],
      ]
    }),
  ),
})

const ANSWERS: Record<string, unknown> = {
  ...homeAnswersOf({ origin: NAS.origin, home: HOME, released: RELEASED_HOME }),
  ...homeAnswersOf({ origin: OTHER.origin, home: OTHER_HOME }),
  ...homeAnswersOf({ origin: SPARSE.origin, home: SPARSE_HOME }),
  ...homeAnswersOf({ origin: SHELVED.origin, home: SHELVED_HOME }),
  [`${SHELVED.origin}${APP_CLIENT_CALLS.listLibraries.path}`]: SHELVED_LIBRARIES,
  [`${NAS.origin}${APP_CLIENT_CALLS.listLibraries.path}`]: [FILMS, SERIES],
  [`${NAS.origin}${pathWithId({ path: APP_CLIENT_CALLS.getItem.path, id: SEVERANCE_PAGE.id })}`]:
    SEVERANCE_PAGE,
  [`${NAS.origin}${pathWithId({ path: APP_CLIENT_CALLS.nextEpisode.path, id: SEVERANCE_PAGE.id })}`]:
    null,
  [`${NAS.origin}${APP_CLIENT_CALLS.getBinge.path}`]: {
    ids: [],
    historyIds: [],
    hasSeenTip: true,
  },
  // A write to the binge list, which the server answers with the list as it then stands.
  [`${NAS.origin}${pathWithId({ path: APP_CLIENT_CALLS.setBinge.path, id: SEVERANCE_PAGE.id })}`]: {
    ids: [SEVERANCE_PAGE.id],
    historyIds: [],
    hasSeenTip: true,
  },
  [`${OTHER.origin}${APP_CLIENT_CALLS.listLibraries.path}`]: [OTHER_SHOWS],
  [`${SPARSE.origin}${APP_CLIENT_CALLS.listLibraries.path}`]: [OTHER_SHOWS, FILMS],
}

/**
 * A client for `server` as it answers: `NAS` with `HOME`, a part at a time (by its newest
 * releases, the films the other way round), its two libraries, Severance's page
 * and the binge list, `OTHER` with its one library, `SPARSE` with an empty shelf before Films,
 * `SHELVED` with eight empty shelves, each 404 to the rest.
 */
export const homeApi = (server: AppServer = NAS): ApiClient =>
  createApiClient({
    baseUrl: server.origin,
    fetch: async (url) => {
      const body = ANSWERS[url]
      return responseOf(body === undefined ? NOT_FOUND : { status: STATUSES.ok, body })
    },
  })
