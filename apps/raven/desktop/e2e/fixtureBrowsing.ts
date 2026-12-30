import type { IncomingMessage, ServerResponse } from 'node:http'
import {
  DEFAULT_DISPLAY_SETTINGS,
  DEFAULT_PLAYBACK_SETTINGS,
  DISCOVERY_PATHS,
  HOME_ROW_TYPES,
  HOME_SEARCH_PARAM,
  HOME_SHELF_TYPES,
  type HomeRow,
  type HomeShelf,
  isFavouriteChange,
  isLibraryViewChange,
  isProgressChange,
  isWatchedChange,
  type Library,
  LIBRARY_KINDS,
  listingPageQuery,
  type ListingPageParams,
  type MediaItem,
  pathFor,
  ROUTES,
  SERVER_METHODS,
  WATCH_TARGET_KINDS,
} from '@raven/core'
import { byId, parseJson, partsOf, sendEmpty, sendJson, sendMissing } from '@/e2e/fixtureHttp'
import {
  catalogOf,
  countsOf,
  type FixtureCatalog,
  FIXTURE_ITEMS,
  FIXTURE_MEDIA,
  dealtFor,
  libraryOf,
  listed,
  mediaOfItem,
  pageOf,
  posterEntriesOf,
} from '@/e2e/fixtureLibrary'
import type { FixtureLock } from '@/e2e/fixtureLock'
import { FIXTURE_MUSIC, musicOf } from '@/e2e/fixtureMusic'
import { createFixtureViewing } from '@/e2e/fixtureViewing'
import { HEADERS } from '@shared/http'

const ITEM_ROUTE = /^\/api\/items\/(\d+)$/u
const SHUFFLE_ROUTE = /^\/api\/items\/(\d+)\/shuffle$/u
const LIBRARY_ROUTE = /^\/api\/libraries\/(\d+)$/u
const HOME_ROW_ROUTE = /^\/api\/home\/rows\/(\d+)$/u
// The locked movies library's own address, under which its listing routes and its sagas sit.
const MOVIES_PATH = byId(ROUTES.getLibrary.path)(FIXTURE_ITEMS.library)
const MOVIES_MISSING = `No library ${FIXTURE_ITEMS.library}`
// One of a library's routes, for the movies library and for the shows library.
const inLibrary = (path: string) => byId(path)(FIXTURE_ITEMS.library)
const inShowLibrary = (path: string) => byId(path)(FIXTURE_ITEMS.showLibrary)
// The web's reads beside the library's: the list, Home, search, favourites, settings and events.
const WEB_PATHS = {
  libraries: ROUTES.listLibraries.path,
  home: ROUTES.getHome.path,
  homeInProgress: ROUTES.getHomeInProgress.path,
  playback: ROUTES.getPlaybackSettings.path,
  display: ROUTES.getDisplaySettings.path,
  events: ROUTES.events.path,
  showNext: byId(ROUTES.nextEpisode.path)(FIXTURE_ITEMS.show),
  sagas: inLibrary(ROUTES.listSagas.path),
  search: ROUTES.searchHome.path,
  people: ROUTES.searchPeople.path,
  favourites: ROUTES.listFavourites.path,
  favouriteTitles: ROUTES.listFavouriteTitles.path,
  favouriteAlbums: ROUTES.listFavouriteAlbums.path,
  favouriteArtists: ROUTES.listFavouriteArtists.path,
  recentAlbums: DISCOVERY_PATHS.recent,
  mixes: DISCOVERY_PATHS.mixes,
  album: byId(ROUTES.getAlbum.path)(FIXTURE_MUSIC.album),
} as const
// `METHOD path` of the one write that names its titles in its body.
const WATCHED_ROUTE = `${ROUTES.setWatched.method} ${ROUTES.setWatched.path}`

// A JSON read's answer, made only when its path is asked for.
type Read = () => unknown

type AnswerProps = {
  request: IncomingMessage
  response: ServerResponse
  body: string | null
}

type AnswerTitleProps = {
  response: ServerResponse
  mediaId: number
  body: string | null
}

/**
 * The library as the web browses it and what the account has watched in it: the libraries,
 * Home, search, favourites, the listings and the items, and the writes that change them.
 */
export type FixtureBrowsing = {
  // The titles as the account sees them now: each with its spot, its heart and its mark.
  seen: () => ReadonlyMap<number, MediaItem>
  // Answers a browsing read or write; false, answering nothing, for any other request.
  answer: (input: AnswerProps) => boolean
  // `PUT /api/media/:id/progress`: keeps the spot when viewing is kept, and answers 204 either way.
  answerProgress: (input: AnswerTitleProps) => void
  // `PUT /api/media/:id/favourite`: hearts a title; a server that keeps no viewing has no such route.
  answerFavourite: (input: AnswerTitleProps) => void
}

type CreateFixtureBrowsingProps = {
  // Each title as `GET /api/media/:id` answers it to an account that has watched nothing.
  media: ReadonlyMap<number, MediaItem>
  hasMusic: boolean
  // Whether it keeps what is watched (`FixtureMode.isViewingKept`).
  isViewingKept: boolean
  lock: FixtureLock
}

export const createFixtureBrowsing = ({
  media,
  hasMusic,
  isViewingKept,
  lock,
}: CreateFixtureBrowsingProps): FixtureBrowsing => {
  const music = hasMusic ? musicOf() : null
  const viewing = createFixtureViewing()
  const seen = (): ReadonlyMap<number, MediaItem> => viewing.seen(media)
  const catalog = (): FixtureCatalog =>
    catalogOf({ media: seen(), inProgress: viewing.inProgress() })
  // How each library is sorted and laid out, which a view change keeps for everyone.
  let libraries: readonly Library[] = [
    ...catalog().libraries,
    ...(music === null
      ? []
      : [
          libraryOf({
            id: FIXTURE_MUSIC.library,
            name: FIXTURE_MUSIC.libraryName,
            kind: LIBRARY_KINDS.music,
          }),
        ]),
  ]
  const musicRows: readonly HomeRow[] =
    music === null
      ? []
      : [
          {
            libraryId: FIXTURE_MUSIC.library,
            type: HOME_ROW_TYPES.albums,
            albums: [...music.albums],
          },
        ]
  // The music pages' reads, which a fixture with no music library does not answer.
  const musicReads: readonly (readonly [string, Read])[] =
    music === null
      ? []
      : [
          [WEB_PATHS.recentAlbums, () => music.recent],
          [WEB_PATHS.mixes, () => []],
          [WEB_PATHS.album, () => music.album],
        ]

  // A library's row on Home: its shelf, its albums, or an empty shelf for a library with none.
  const homeRowOf = (libraryId: number): HomeRow =>
    [...catalog().home.shelves, ...musicRows].find((row) => row.libraryId === libraryId) ?? {
      libraryId,
      type: HOME_SHELF_TYPES.media,
      media: [],
    }

  type AskedProps = { request: IncomingMessage; query: URLSearchParams }

  // A row for each library holding a title the search names; the locked library's only when it is open.
  const foundFor = ({ request, query }: AskedProps): HomeShelf[] => {
    const { movies, shows } = catalog()
    const search = query.get(HOME_SEARCH_PARAM) ?? ''
    const params = { search, sort: listingPageQuery.decode({}).sort }
    const films = lock.canSee(request)
      ? listed({ entries: movies, titleOf: ({ title }) => title, ...params })
      : []
    const series = listed({ entries: shows, titleOf: ({ show }) => show.title, ...params })
    const rows: HomeShelf[] = [
      { libraryId: FIXTURE_ITEMS.library, type: HOME_SHELF_TYPES.media, media: films },
      { libraryId: FIXTURE_ITEMS.showLibrary, type: HOME_SHELF_TYPES.shows, shows: series },
    ]
    return rows.filter((row) =>
      row.type === HOME_SHELF_TYPES.media ? row.media.length > 0 : row.shows.length > 0,
    )
  }

  // The shows library's episodes, as the account sees them now.
  const episodes = () =>
    [...seen().values()].filter(({ libraryId }) => libraryId === FIXTURE_ITEMS.showLibrary)

  /**
   * Each library's listing routes: its counts, its index and a page of it. The movies library
   * lists its videos and the shows library its shows.
   */
  const listingReads = (params: ListingPageParams): (readonly [string, Read])[] => {
    const films = () =>
      listed({ entries: catalog().movies, titleOf: ({ title }) => title, ...params })
    const series = () =>
      listed({ entries: catalog().shows, titleOf: ({ show }) => show.title, ...params })
    return [
      [
        inLibrary(ROUTES.getLibraryCounts.path),
        () => countsOf({ media: catalog().movies, sagas: catalog().sagas.length }),
      ],
      [
        pathFor({ path: ROUTES.getMediaIndex.path, params: { libraryId: FIXTURE_ITEMS.library } }),
        () => ({ total: films().length, jumps: null }),
      ],
      [
        pathFor({ path: ROUTES.listMediaPage.path, params: { libraryId: FIXTURE_ITEMS.library } }),
        () => ({ total: films().length, items: pageOf({ entries: films(), ...params }) }),
      ],
      [
        inShowLibrary(ROUTES.getLibraryCounts.path),
        () => countsOf({ media: episodes(), sagas: 0 }),
      ],
      [
        pathFor({
          path: ROUTES.getShowIndex.path,
          params: { libraryId: FIXTURE_ITEMS.showLibrary },
        }),
        () => ({ total: series().length, jumps: null, unmatched: [] }),
      ],
      [
        pathFor({
          path: ROUTES.listShowPage.path,
          params: { libraryId: FIXTURE_ITEMS.showLibrary },
        }),
        () => ({ total: series().length, shows: pageOf({ entries: series(), ...params }) }),
      ],
    ]
  }

  // The web's JSON reads that name a path of their own, by that path.
  const readsOf = ({ request, query }: AskedProps): ReadonlyMap<string, Read> =>
    new Map<string, Read>([
      [WEB_PATHS.libraries, () => libraries],
      [WEB_PATHS.home, () => catalog().home],
      [WEB_PATHS.homeInProgress, () => catalog().home.inProgress],
      [WEB_PATHS.search, () => foundFor({ request, query })],
      // No one is credited on the fixture's titles, so no name is found.
      [WEB_PATHS.people, () => []],
      [
        WEB_PATHS.favourites,
        () => posterEntriesOf({ media: seen(), mediaIds: viewing.favourites() }),
      ],
      // No show, season, album or artist of the fixture's can be a favourite.
      [WEB_PATHS.favouriteTitles, () => []],
      [WEB_PATHS.favouriteAlbums, () => []],
      [WEB_PATHS.favouriteArtists, () => []],
      [WEB_PATHS.playback, () => DEFAULT_PLAYBACK_SETTINGS],
      [WEB_PATHS.display, () => DEFAULT_DISPLAY_SETTINGS],
      [WEB_PATHS.showNext, () => seen().get(FIXTURE_MEDIA.firstEpisode) ?? null],
      [WEB_PATHS.sagas, () => catalog().sagas],
      ...listingReads(listingPageQuery.decode(Object.fromEntries(query))),
      ...musicReads,
    ])

  // How a browsing read answers a request; null for any other.
  const readOf = ({ request, response }: Omit<AnswerProps, 'body'>): (() => void) | null => {
    if (request.method !== SERVER_METHODS.get) return null
    const { pathname, query } = partsOf(request.url ?? '')
    // Open and quiet: the fixture's library never changes under the page.
    if (pathname === WEB_PATHS.events) {
      return () => {
        response.writeHead(200, {
          [HEADERS.contentType]: 'text/event-stream',
          [HEADERS.cacheControl]: 'no-store',
        })
        response.flushHeaders()
      }
    }
    const read = readsOf({ request, query }).get(pathname)
    if (read !== undefined) {
      return () => {
        const isOfLockedLibrary = pathname.startsWith(`${MOVIES_PATH}/`)
        if (isOfLockedLibrary && lock.isHeldBack({ request, response, missing: MOVIES_MISSING })) {
          return
        }
        sendJson({ response, status: 200, body: read() })
      }
    }
    const homeRow = HOME_ROW_ROUTE.exec(pathname)
    if (homeRow !== null) {
      return () => sendJson({ response, status: 200, body: homeRowOf(Number(homeRow[1])) })
    }
    // Public, as the server's is: a library's settings hold nothing the lock keeps back.
    const libraryId = Number(LIBRARY_ROUTE.exec(pathname)?.[1] ?? 0)
    const found = libraries.find(({ id }) => id === libraryId)
    if (found !== undefined) return () => sendJson({ response, status: 200, body: found })
    const dealt = dealtFor({
      media: seen(),
      itemId: Number(SHUFFLE_ROUTE.exec(pathname)?.[1] ?? 0),
    })
    if (dealt !== null) return () => sendJson({ response, status: 200, body: dealt })
    const itemRoute = ITEM_ROUTE.exec(pathname)
    if (itemRoute === null) return null
    return () => {
      const itemId = Number(itemRoute[1])
      const item = catalog().items.get(itemId)
      const missing = `No item ${itemId}`
      if (item === undefined) {
        return sendJson({ response, status: 404, body: { message: missing } })
      }
      if (lock.isHeldBack({ request, response, missing })) return
      return sendJson({ response, status: 200, body: item })
    }
  }

  type AnswerViewProps = { response: ServerResponse; library: Library; body: string | null }

  // `PUT /api/libraries/:id/view`: keeps how a library is sorted and laid out, for everyone.
  const answerView = ({ response, library, body }: AnswerViewProps) => {
    const change = parseJson(body)
    if (!isLibraryViewChange(change)) {
      return sendJson({ response, status: 400, body: { message: 'Not a view' } })
    }
    const changed = { ...library, settings: { ...library.settings, ...change } }
    libraries = libraries.map((other) => (other.id === library.id ? changed : other))
    return sendJson({ response, status: 200, body: changed })
  }

  type AnswerWatchedProps = { response: ServerResponse; body: string | null }

  // `PUT /api/watched`: marks every title its targets name, a file by its id and an item by its files.
  const answerWatched = ({ response, body }: AnswerWatchedProps) => {
    const change = parseJson(body)
    if (!isViewingKept || !isWatchedChange(change)) return sendMissing(response)
    viewing.setWatched({
      mediaIds: change.targets.flatMap((target) =>
        target.kind === WATCH_TARGET_KINDS.media ? [target.id] : mediaOfItem(target.id),
      ),
      isWatched: change.watched,
    })
    return sendEmpty({ response, status: 204 })
  }

  return {
    seen,
    answer: ({ request, response, body }) => {
      const path = request.url ?? ''
      if (`${request.method ?? ''} ${path}` === WATCHED_ROUTE) {
        answerWatched({ response, body })
        return true
      }
      const viewed =
        request.method === ROUTES.setLibraryView.method
          ? libraries.find(({ id }) => byId(ROUTES.setLibraryView.path)(id) === path)
          : undefined
      if (viewed !== undefined) {
        answerView({ response, library: viewed, body })
        return true
      }
      const read = readOf({ request, response })
      if (read === null) return false
      read()
      return true
    },
    answerProgress: ({ response, mediaId, body }) => {
      const change = parseJson(body)
      if (isViewingKept && isProgressChange(change)) {
        viewing.saveSpot({ mediaId, position: change.position })
      }
      sendEmpty({ response, status: 204 })
    },
    answerFavourite: ({ response, mediaId, body }) => {
      const change = parseJson(body)
      // A server that keeps no viewing has no favourites to change, as before it kept any.
      if (!isViewingKept || !isFavouriteChange(change)) return sendMissing(response)
      viewing.setFavourite({ mediaId, isFavourite: change.favourite })
      sendJson({ response, status: 200, body: seen().get(mediaId) })
    },
  }
}
