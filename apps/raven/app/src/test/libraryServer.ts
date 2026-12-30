import {
  APP_CLIENT_CALLS,
  type ApiClient,
  type AppClientCall,
  ITEM_TYPES,
  LIBRARY_VIEWS,
  DEFAULT_SAGA_BACKDROP,
  type HistoryEntry,
  type ItemSummary,
  type Library,
  LISTING_FILTERS,
  LISTING_PAGE,
  type ListingFacets,
  MATCH_STATES,
  MEDIA_GROUPINGS,
  MEDIA_SORTS,
  type ListingFilters,
  type MediaItem,
  type MediaSort,
  type PosterEntry,
  type Saga,
  type ShowEntry,
  type ShowListing,
  createApiClient,
  isMediaList,
  isShowListing,
  jumpScale,
  jumpStripOf,
  WATCHED_FILTERS,
  listingPageQuery,
  mediaEntryKey,
  mediaListQuery,
  pickedCount,
  showEntryKey,
} from '@raven/core'
import { allowlistedFetch } from '@raven/native/headless'
import {
  NOT_FOUND,
  STATUSES,
  pathWithId,
  responseOf,
  mediaItemFor,
  summaryFor,
} from '@raven/native/testing'

import { FILMS, NAS, SERIES } from '@/test/homeServer'
import { type StudioLists, studioAnswer } from '@/test/studioServer'

type MovieForProps = {
  id: number
  title: string
  year: number
  addedAt: string
}

const movieFor = ({ id, title, year, addedAt }: MovieForProps) =>
  mediaItemFor({
    id,
    libraryId: FILMS.id,
    title,
    fileName: `${title} (${year}).mkv`,
    match: MATCH_STATES.matched,
    addedAt,
    item: summaryFor({ id: id + 20, title, year }),
  })

export const ASHFALL_GATE = movieFor({
  id: 30,
  title: 'Ashfall Gate',
  year: 2021,
  addedAt: '2026-10-10T00:00:00.000Z',
})
export const BUSBOYS = movieFor({
  id: 31,
  title: 'Busboys',
  year: 2026,
  addedAt: '2026-10-16T00:00:00.000Z',
})
export const NIGHT_TRAIN = movieFor({
  id: 32,
  title: 'Night Train',
  year: 2025,
  addedAt: '2026-10-12T00:00:00.000Z',
})

type ShowForProps = { id: number; title: string }

const showFor = ({ id, title }: ShowForProps): ShowEntry => ({
  show: summaryFor({ id, type: ITEM_TYPES.show, title, year: 2024 }),
  episodes: 8,
  latestAired: null,
  seasons: 1,
  totalEpisodes: 8,
  libraryId: null,
  watchedEpisodes: 0,
  endedYear: null,
  addedAt: '2026-10-16T00:00:00.000Z',
  bitrate: 4_000_000,
  next: null,
})

// A TV library's shows as the server sorts them by title: past a leading "The".
const SHOWS: ShowListing = {
  shows: [
    showFor({ id: 60, title: 'Ashfall' }),
    showFor({ id: 61, title: 'The Beacon' }),
    showFor({ id: 62, title: 'Saltmarsh' }),
  ],
  unmatched: [],
}

// The letters a long library's titles run through, a run of films each.
const ARCHIVE_LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXY'

// How many films each letter of the long library holds.
export const ARCHIVE_PER_LETTER = 8

// A movie library long enough to need many pages: its films by title, a run under each letter.
export const ARCHIVE: Library = {
  ...FILMS,
  id: 3,
  name: 'Archive',
  itemCount: ARCHIVE_LETTERS.length * ARCHIVE_PER_LETTER,
}

const ARCHIVE_FILMS: MediaItem[] = [...ARCHIVE_LETTERS].flatMap((letter, run) =>
  Array.from({ length: ARCHIVE_PER_LETTER }, (_, at) => {
    const n = run * ARCHIVE_PER_LETTER + at
    const title = `${letter.repeat(3)} ${String(n).padStart(3, '0')}`
    return mediaItemFor({
      id: 1000 + n,
      libraryId: ARCHIVE.id,
      title,
      fileName: `${title}.mkv`,
      match: MATCH_STATES.matched,
      item: summaryFor({ id: 5000 + n, title, year: 2000 }),
    })
  }),
)

// The title of the long library's film at `at`, in its title order.
export const archiveTitleAt = (at: number): string => ARCHIVE_FILMS[at]?.title ?? ''

type LibraryPathProps = {
  call: AppClientCall
  library: Library
  sort?: MediaSort
  // What the library's search box asks for.
  search?: string
}

// A library route's path for `library`, with the listing's query when it has a sort.
export const libraryPath = ({ call, library, sort, search }: LibraryPathProps): string => {
  const path = pathWithId({ path: call.path, id: library.id })
  return sort === undefined ? path : `${path}?${mediaListQuery.encode({ sort, search })}`
}

// Where the page starts, beside the listing's path.
type PagePathProps = LibraryPathProps & { offset: number }

// A page's path for `library`, as the screen asks it: `LISTING_PAGE.size` entries from `offset`.
export const pagePath = ({ call, library, sort, search, offset }: PagePathProps): string =>
  `${pathWithId({ path: call.path, id: library.id })}?${listingPageQuery.encode({
    sort,
    search,
    offset,
    limit: LISTING_PAGE.size,
  })}`

// What a viewer types in Films' search box to find Busboys, and to find nothing.
export const FILM_SEARCHES = { busboys: 'bus', nothing: 'zzz' } as const

const {
  getLibrary,
  listHistory,
  listInProgress,
  listLibraries,
  listLibraryFavourites,
  listLibraryFavouriteTitles,
  listMedia,
  listSagas,
  listShows,
  listMediaPage,
  listShowPage,
  getMediaIndex,
  getShowIndex,
  getListingFacets,
} = APP_CLIENT_CALLS

// Ashfall Gate, watched, then Night Train: one TMDB collection, oldest first.
export const NIGHT_SAGA: Saga = {
  tmdbId: '77',
  name: 'Night Trains',
  backdrop: DEFAULT_SAGA_BACKDROP,
  media: [{ ...ASHFALL_GATE, watched: true }, NIGHT_TRAIN],
}

// Films by title, date added or rating, and searched; Series by title or rating.
const ANSWERS: Record<string, unknown> = {
  [listLibraries.path]: [FILMS, SERIES],
  [libraryPath({ call: getLibrary, library: FILMS })]: FILMS,
  [libraryPath({ call: getLibrary, library: SERIES })]: SERIES,
  [libraryPath({ call: getLibrary, library: ARCHIVE })]: ARCHIVE,
  [libraryPath({ call: listMedia, library: ARCHIVE, sort: MEDIA_SORTS.title })]: ARCHIVE_FILMS,
  [libraryPath({ call: listMedia, library: FILMS, sort: MEDIA_SORTS.title })]: [
    ASHFALL_GATE,
    BUSBOYS,
    NIGHT_TRAIN,
  ],
  [libraryPath({ call: listMedia, library: FILMS, sort: MEDIA_SORTS.added })]: [
    BUSBOYS,
    NIGHT_TRAIN,
    ASHFALL_GATE,
  ],
  [libraryPath({
    call: listMedia,
    library: FILMS,
    sort: MEDIA_SORTS.title,
    search: FILM_SEARCHES.busboys,
  })]: [BUSBOYS],
  [libraryPath({
    call: listMedia,
    library: FILMS,
    sort: MEDIA_SORTS.title,
    search: FILM_SEARCHES.nothing,
  })]: [],
  [libraryPath({ call: listMedia, library: FILMS, sort: MEDIA_SORTS.ratingHigh })]: [
    BUSBOYS,
    NIGHT_TRAIN,
    ASHFALL_GATE,
  ],
  [libraryPath({
    call: listMedia,
    library: FILMS,
    sort: MEDIA_SORTS.ratingHigh,
    search: FILM_SEARCHES.busboys,
  })]: [BUSBOYS],
  [libraryPath({
    call: listMedia,
    library: FILMS,
    sort: MEDIA_SORTS.ratingHigh,
    search: FILM_SEARCHES.nothing,
  })]: [],
  [libraryPath({ call: listShows, library: SERIES, sort: MEDIA_SORTS.title })]: SHOWS,
  [libraryPath({ call: listShows, library: SERIES, sort: MEDIA_SORTS.ratingHigh })]: SHOWS,
  [libraryPath({ call: listInProgress, library: FILMS })]: [],
  [libraryPath({ call: listInProgress, library: SERIES })]: [],
  [libraryPath({ call: listInProgress, library: ARCHIVE })]: [],
}

// The decades Films can be narrowed by, and the films out in each.
export const FILM_DECADES = {
  twenties: { value: '2020', label: '2020s' },
  nineties: { value: '1990', label: '1990s' },
} as const

// What Films can be narrowed by: two of its films unwatched, every one out in the 2020s and none in the 1990s.
const FILM_FACETS: ListingFacets = {
  whole: 3,
  total: 3,
  filters: [
    {
      filter: LISTING_FILTERS.watched,
      choices: [
        { value: WATCHED_FILTERS.unwatched, label: 'Unwatched', count: 2 },
        { value: WATCHED_FILTERS.inProgress, label: 'In progress', count: 1 },
      ],
    },
    {
      filter: LISTING_FILTERS.decade,
      choices: [
        { ...FILM_DECADES.twenties, count: 3 },
        { ...FILM_DECADES.nineties, count: 0 },
      ],
    },
  ],
}

type FacetsAnswerProps = { path: string; facets: (filters: ListingFilters) => ListingFacets | null }

// What Films can be narrowed by, under the filters `path` asks with; undefined for any other path.
const facetsAnswer = ({ path, facets }: FacetsAnswerProps): unknown => {
  const [route, query = ''] = path.split('?')
  return route === pathWithId({ path: getListingFacets.path, id: FILMS.id })
    ? (facets(mediaListQuery.decode(query).filters ?? {}) ?? undefined)
    : undefined
}

// Films narrowed to one unwatched film once anything is picked, whatever it is.
const filmFacetsFor = (filters: ListingFilters): ListingFacets => ({
  ...FILM_FACETS,
  total: pickedCount(filters) === 0 ? FILM_FACETS.whole : 1,
})

type WholeOfProps = { call: AppClientCall; library: Library; query: string }

/**
 * The whole listing a page or index is cut from: the listing's own answer for its sort and
 * search, and a random order's deal as the title order, which a test does not depend on.
 */
const wholeOf = ({ call, library, query }: WholeOfProps): unknown => {
  const { sort, search, filters = {} } = mediaListQuery.decode(query)
  const dealt = sort === MEDIA_SORTS.random ? MEDIA_SORTS.title : sort
  const whole = ANSWERS[libraryPath({ call, library, sort: dealt, search })]
  // Anything picked leaves the listing its last alone, as `filmFacetsFor` counts it.
  return pickedCount(filters) > 0 && isMediaList(whole) ? whole.slice(-1) : whole
}

type ListingAnswerProps = { library: Library; route: string; query: string }

/**
 * The paged listing's routes, cut from the whole listings as the server cuts them: a page of
 * `limit` from `offset`, or the index, how many the listing holds and its jump strip, each mark
 * with the place of its first entry, a TV library's unmatched files counted after its shows.
 */
const listingAnswer = ({ library, route, query }: ListingAnswerProps): unknown => {
  const source = library.settings.ratingsSource
  const { sort } = mediaListQuery.decode(query)
  const { offset, limit } = listingPageQuery.decode(query)
  const files = wholeOf({ call: listMedia, library, query })
  const listing = wholeOf({ call: listShows, library, query })
  if (route === listMediaPage.path && isMediaList(files)) {
    return { total: files.length, items: files.slice(offset, offset + limit) }
  }
  if (route === listShowPage.path && isShowListing(listing)) {
    return { total: listing.shows.length, shows: listing.shows.slice(offset, offset + limit) }
  }
  if (route === getMediaIndex.path && isMediaList(files)) {
    const scale = jumpScale({ sort, files, source })
    return {
      total: files.length,
      jumps: scale && jumpStripOf({ scale, order: files.map(mediaEntryKey) }),
    }
  }
  if (route === getShowIndex.path && isShowListing(listing)) {
    const { shows, unmatched } = listing
    const scale = jumpScale({ sort, files: unmatched, shows, source })
    const order = [...shows.map(({ show }) => showEntryKey(show)), ...unmatched.map(mediaEntryKey)]
    return { total: shows.length, jumps: scale && jumpStripOf({ scale, order }), unmatched }
  }
  return undefined
}

// The paged listing's routes, by their path's pattern.
const LISTING_ROUTES = [listMediaPage, listShowPage, getMediaIndex, getShowIndex].map(
  ({ path }) => path,
)

type PagedAnswerProps = { path: string; libraries: readonly Library[] }

// What a paged listing's route answers for `path`, or undefined for any other path.
const pagedAnswer = ({ path, libraries }: PagedAnswerProps): unknown => {
  const [route, query = ''] = path.split('?')
  return [FILMS, SERIES, ARCHIVE, ...libraries]
    .flatMap((library) =>
      LISTING_ROUTES.filter(
        (pattern) => pathWithId({ path: pattern, id: library.id }) === route,
      ).map((pattern) => listingAnswer({ library, route: pattern, query })),
    )
    .find((answer) => answer !== undefined)
}

// Night Train, stopped twenty minutes in, as Films' in-progress route lists it.
export const NIGHT_TRAIN_IN_PROGRESS: PosterEntry = {
  media: { ...NIGHT_TRAIN, position: 1200 },
  poster: null,
}

// Busboys, watched to the end once, as Films' history lists it.
export const BUSBOYS_FINISHED: HistoryEntry = {
  media: { ...BUSBOYS, watched: true },
  lastPlayedAt: '2026-11-01T20:00:00.000Z',
  plays: 1,
  furthest: 5400,
  watched: true,
  marked: false,
  poster: null,
}

// Films as it would be once a viewer on the web groups it by resolution.
export const GROUPED_FILMS: Library = {
  ...FILMS,
  settings: { ...FILMS.settings, view: LIBRARY_VIEWS.grouped, groupBy: MEDIA_GROUPINGS.resolution },
}

type LibraryApiProps = {
  // Hears the path and query of every request.
  record?: (path: string) => void
  // Answers that stand in for these libraries' own.
  libraries?: () => Library[]
  // What each answer waits on, by its path and query, so a test can look while it waits.
  reads?: (path: string) => Promise<void>
  // Whether the server is too old to say what a library can be narrowed by.
  isUnfiltered?: () => boolean
  // What Films has in progress; nothing unless a test says.
  inProgress?: () => PosterEntry[]
  // Films' sagas; `NIGHT_SAGA` unless a test says.
  sagas?: () => Saga[]
  // Films' favourite videos; none unless a test says.
  favourites?: () => PosterEntry[]
  // Films' favourite shows and seasons; none unless a test says.
  favouriteTitles?: () => ItemSummary[]
  // What was finished in Films; nothing unless a test says.
  finished?: () => HistoryEntry[]
  // The studios, every library's and Films' own; none unless a test says.
  studios?: () => StudioLists
}

/**
 * A movie library and a show library, behind the app's allowlist so an unlisted call fails
 * the test. The app keeps one client per server, so what a test changes is read per request.
 */
export const libraryApi = ({
  record = () => undefined,
  libraries = () => [],
  reads = async () => undefined,
  isUnfiltered = () => false,
  inProgress = () => [],
  sagas = () => [NIGHT_SAGA],
  favourites = () => [],
  favouriteTitles = () => [],
  finished = () => [],
  studios = () => ({ every: [], films: [] }),
}: LibraryApiProps = {}): ApiClient => {
  const bodyFor = (path: string): unknown => {
    if (path === libraryPath({ call: listInProgress, library: FILMS })) return inProgress()
    if (path === libraryPath({ call: listSagas, library: FILMS })) return sagas()
    if (path === libraryPath({ call: listLibraryFavourites, library: FILMS })) return favourites()
    if (path === libraryPath({ call: listLibraryFavouriteTitles, library: FILMS }))
      return favouriteTitles()
    // The history is asked with a limit, which the answer here does not depend on.
    if (path.startsWith(`${libraryPath({ call: listHistory, library: FILMS })}?`)) return finished()
    return (
      ANSWERS[path] ??
      facetsAnswer({
        path,
        facets: (filters) => (isUnfiltered() ? null : filmFacetsFor(filters)),
      }) ??
      studioAnswer({ path, lists: studios() }) ??
      pagedAnswer({ path, libraries: libraries() })
    )
  }
  return createApiClient({
    baseUrl: NAS.origin,
    fetch: allowlistedFetch({
      fetch: async (url) => {
        const path = url.slice(NAS.origin.length)
        record(path)
        await reads(path)
        const override = libraries().find(
          (library) => path === libraryPath({ call: getLibrary, library }),
        )
        const body = override ?? bodyFor(path)
        return responseOf(body === undefined ? NOT_FOUND : { status: STATUSES.ok, body })
      },
    }),
  })
}
