import {
  DEFAULT_SAGA_BACKDROP,
  type EpisodeSummary,
  HOME_SHELF_TYPES,
  type Home,
  isHome,
  isItemDetails,
  isLibraryList,
  isSagaList,
  type ItemDetails,
  type ItemSummary,
  ITEM_TYPES,
  type Library,
  LIBRARY_KINDS,
  type LibraryCounts,
  type ListingPageParams,
  MARKER_KINDS,
  MARKER_SOURCES,
  MEDIA_SORTS,
  type MediaItem,
  type MediaMarkers,
  type MediaSort,
  type PosterEntry,
  type Saga,
  type SeasonSummary,
  type ShowEntry,
} from '@raven/core'
import { details, library, summary } from '@/main/test/serverFakes'

/**
 * The titles the fixture holds, by media id. `page` answers its file with an HTML page and a
 * 200, as a proxy's sign-in page in front of a server does; `redirecting` sends its file from
 * the second listener. The episodes are the show's.
 */
export const FIXTURE_MEDIA = {
  first: 1,
  second: 2,
  redirecting: 3,
  page: 4,
  firstEpisode: 5,
  secondEpisode: 6,
} as const

/**
 * The libraries and items the fixture holds, by the ids its pages and download links name: a
 * movies library with two movies, whose files are `first` and `second`, and a shows library with
 * a show, its season and the season's two episodes. The saga holds the two movies.
 */
export const FIXTURE_ITEMS = {
  library: 1,
  showLibrary: 2,
  show: 10,
  season: 11,
  firstEpisode: 12,
  secondEpisode: 13,
  firstMovie: 20,
  secondMovie: 21,
  saga: '100',
} as const

// The names of the fixture's film and show libraries, as Home's shelves and the tabs show them.
export const FIXTURE_LIBRARIES = { movies: 'Fixture Movies', shows: 'Fixture Shows' } as const

// What each title is called, as the web shows it.
export const FIXTURE_TITLES = {
  first: 'Fixture One',
  second: 'Fixture Two',
  show: 'Fixture Show',
  season: 'Season 1',
  firstEpisode: 'Episode One',
  secondEpisode: 'Episode Two',
} as const

const ADDED_AT = '2026-10-16T00:00:00.000Z'
const FIXTURE_YEAR = 2026

// How a movie is named where its year goes with it: the player, the download dialog, Downloads.
export const FIXTURE_MOVIE_NAMES = {
  first: `${FIXTURE_TITLES.first} (${FIXTURE_YEAR})`,
  second: `${FIXTURE_TITLES.second} (${FIXTURE_YEAR})`,
} as const

const FIXTURE_SHOW = { id: FIXTURE_ITEMS.show, title: FIXTURE_TITLES.show }

type MovieSummaryProps = { id: number; title: string }

const movieSummary = ({ id, title }: MovieSummaryProps): ItemSummary =>
  summary({ id, type: ITEM_TYPES.movie, title, year: FIXTURE_YEAR })

type EpisodeSummaryProps = {
  id: number
  number: number
  title: string
}

const episodeSummary = ({ id, number, title }: EpisodeSummaryProps): ItemSummary =>
  summary({
    id,
    type: ITEM_TYPES.episode,
    title,
    year: null,
    show: FIXTURE_SHOW,
    season: 1,
    episode: number,
  })

// The item each title is, so its card links to its page; null for a file matched to none.
export const FIXTURE_TITLE_ITEMS: ReadonlyMap<number, ItemSummary> = new Map([
  [
    FIXTURE_MEDIA.first,
    movieSummary({ id: FIXTURE_ITEMS.firstMovie, title: FIXTURE_TITLES.first }),
  ],
  [
    FIXTURE_MEDIA.second,
    movieSummary({ id: FIXTURE_ITEMS.secondMovie, title: FIXTURE_TITLES.second }),
  ],
  [
    FIXTURE_MEDIA.firstEpisode,
    episodeSummary({
      id: FIXTURE_ITEMS.firstEpisode,
      number: 1,
      title: FIXTURE_TITLES.firstEpisode,
    }),
  ],
  [
    FIXTURE_MEDIA.secondEpisode,
    episodeSummary({
      id: FIXTURE_ITEMS.secondEpisode,
      number: 2,
      title: FIXTURE_TITLES.secondEpisode,
    }),
  ],
])

const seasonSummary = summary({
  id: FIXTURE_ITEMS.season,
  type: ITEM_TYPES.season,
  title: FIXTURE_TITLES.season,
  year: null,
  show: FIXTURE_SHOW,
  season: 1,
})

type SeasonCardProps = { episodes: readonly MediaItem[] }

// The season's card on the show's page, counting the episodes the viewer has watched.
const seasonCard = ({ episodes }: SeasonCardProps): SeasonSummary => ({
  ...seasonSummary,
  type: ITEM_TYPES.season,
  episodeCount: episodes.length,
  watchedCount: episodes.filter(({ watched }) => watched).length,
  runtime: null,
})

type EpisodeCardProps = {
  item: ItemSummary
  primary: MediaItem
}

const episodeCard = ({ item, primary }: EpisodeCardProps): EpisodeSummary => ({
  ...item,
  type: ITEM_TYPES.episode,
  summary: null,
  released: null,
  runtime: null,
  stillVersion: null,
  watched: primary.watched,
  primary,
})

type TitleDetailsProps = { item: ItemSummary; primary: MediaItem }

// A movie's or an episode's own page: the item, with its file as its one version.
const titleDetails = ({ item, primary }: TitleDetailsProps): ItemDetails =>
  details({ ...item, tmdbId: String(item.id), versions: [primary] })

type LibraryOfProps = {
  id: number
  name: string
  kind: Library['settings']['kind']
}

// A library as the server lists it, named and of a kind.
export const libraryOf = ({ id, name, kind }: LibraryOfProps): Library => {
  const base = library({ id, watchedPercent: 90 })
  return { ...base, name, settings: { ...base.settings, kind } }
}

const itemOf = (mediaId: number): ItemSummary => {
  const found = FIXTURE_TITLE_ITEMS.get(mediaId)
  if (found === undefined) throw new Error(`The fixture has no item for media ${mediaId}`)
  return found
}

export type FixtureCatalog = {
  items: ReadonlyMap<number, ItemDetails>
  libraries: readonly Library[]
  sagas: readonly Saga[]
  home: Home
  // The movies library's videos and the shows library's shows, in the order each was added.
  movies: readonly MediaItem[]
  shows: readonly ShowEntry[]
}

type MediaOfProps = {
  media: ReadonlyMap<number, MediaItem>
  mediaId: number
}

const mediaOf = ({ media, mediaId }: MediaOfProps) => {
  const found = media.get(mediaId)
  if (found === undefined) throw new Error(`The fixture lost media ${mediaId}`)
  return found
}

type PosterEntriesOfProps = {
  media: ReadonlyMap<number, MediaItem>
  mediaIds: readonly number[]
}

/**
 * Videos as Continue watching and Favourites list them, each under the poster its card shows: a
 * movie's own, an episode's season's.
 */
export const posterEntriesOf = ({ media, mediaIds }: PosterEntriesOfProps): PosterEntry[] =>
  mediaIds.flatMap((mediaId) => {
    const found = media.get(mediaId)
    if (found === undefined) return []
    const isEpisode = (found.item?.type ?? null) === ITEM_TYPES.episode
    return [{ media: found, poster: isEpisode ? seasonSummary : found.item }]
  })

type CatalogOfProps = {
  media: ReadonlyMap<number, MediaItem>
  // The titles with a saved spot, the most recently watched first; none on a server that keeps no viewing.
  inProgress?: readonly number[]
}

/**
 * What the server's library routes answer, built on the titles as `GET /api/media/:id` answers
 * them, and checked against core's guards so a page never reads a shape the server never sends.
 */
export const catalogOf = ({ media, inProgress = [] }: CatalogOfProps): FixtureCatalog => {
  const first = mediaOf({ media, mediaId: FIXTURE_MEDIA.first })
  const second = mediaOf({ media, mediaId: FIXTURE_MEDIA.second })
  const firstEpisode = mediaOf({ media, mediaId: FIXTURE_MEDIA.firstEpisode })
  const secondEpisode = mediaOf({ media, mediaId: FIXTURE_MEDIA.secondEpisode })
  const titlePages = [...FIXTURE_TITLE_ITEMS].map(([mediaId, item]): [number, ItemDetails] => [
    item.id,
    titleDetails({ item, primary: mediaOf({ media, mediaId }) }),
  ])
  const items: ReadonlyMap<number, ItemDetails> = new Map([
    ...titlePages,
    [
      FIXTURE_ITEMS.show,
      details({
        id: FIXTURE_ITEMS.show,
        type: ITEM_TYPES.show,
        title: FIXTURE_TITLES.show,
        year: null,
        tmdbId: String(FIXTURE_ITEMS.show),
        children: [seasonCard({ episodes: [firstEpisode, secondEpisode] })],
      }),
    ],
    [
      FIXTURE_ITEMS.season,
      details({
        ...seasonSummary,
        tmdbId: String(FIXTURE_ITEMS.season),
        children: [firstEpisode, secondEpisode].map((primary) =>
          episodeCard({ item: itemOf(primary.id), primary }),
        ),
      }),
    ],
  ])
  const libraries = [
    libraryOf({
      id: FIXTURE_ITEMS.library,
      name: FIXTURE_LIBRARIES.movies,
      kind: LIBRARY_KINDS.movies,
    }),
    libraryOf({
      id: FIXTURE_ITEMS.showLibrary,
      name: FIXTURE_LIBRARIES.shows,
      kind: LIBRARY_KINDS.shows,
    }),
  ]
  const sagas: Saga[] = [
    {
      tmdbId: FIXTURE_ITEMS.saga,
      name: 'Fixture Saga',
      backdrop: DEFAULT_SAGA_BACKDROP,
      media: [first, second],
    },
  ]
  const movies = [first, second]
  const episodes = [firstEpisode, secondEpisode]
  const shows: ShowEntry[] = [
    {
      show: summary({ ...FIXTURE_SHOW, type: ITEM_TYPES.show, year: null }),
      libraryId: FIXTURE_ITEMS.showLibrary,
      episodes: episodes.length,
      latestAired: null,
      seasons: 1,
      totalEpisodes: episodes.length,
      watchedEpisodes: episodes.filter(({ watched }) => watched).length,
      endedYear: null,
      addedAt: ADDED_AT,
      bitrate: null,
      next: episodes.find(({ watched }) => !watched) ?? null,
    },
  ]
  const home: Home = {
    inProgress: posterEntriesOf({ media, mediaIds: inProgress }),
    shelves: [
      { libraryId: FIXTURE_ITEMS.library, type: HOME_SHELF_TYPES.media, media: movies },
      { libraryId: FIXTURE_ITEMS.showLibrary, type: HOME_SHELF_TYPES.shows, shows },
    ],
  }
  if (![...items.values()].every(isItemDetails) || !isLibraryList(libraries)) {
    throw new Error('The fixture library is not what the server answers')
  }
  if (!isSagaList(sagas) || !isHome(home)) {
    throw new Error('The fixture saga or home is not what the server answers')
  }
  return { items, libraries, sagas, home, movies, shows }
}

// The videos each item stands for: a movie's or an episode's own file, a show's or a season's episodes.
export const mediaOfItem = (itemId: number): number[] => {
  if (itemId === FIXTURE_ITEMS.show || itemId === FIXTURE_ITEMS.season) {
    return [FIXTURE_MEDIA.firstEpisode, FIXTURE_MEDIA.secondEpisode]
  }
  return [...FIXTURE_TITLE_ITEMS].flatMap(([mediaId, item]) =>
    item.id === itemId ? [mediaId] : [],
  )
}

type ListedProps<T> = Pick<ListingPageParams, 'search' | 'sort'> & {
  entries: readonly T[]
  titleOf: (entry: T) => string
}

// The two sorts by title, A to Z and Z to A; every other sort leaves the entries as the library added them.
const TITLE_DIRECTIONS: ReadonlyMap<MediaSort, number> = new Map([
  [MEDIA_SORTS.title, 1],
  [MEDIA_SORTS.titleDesc, -1],
])

/**
 * A library's listing as `?q=&sort=` asks for it: the entries whose title holds the search, by
 * title either way for the two title sorts. The fixture's titles share every other fact (their
 * year, their date added), so any other sort leaves them in the order they were added.
 */
export const listed = <T>({ entries, titleOf, search, sort }: ListedProps<T>): T[] => {
  const wanted = search.trim().toLowerCase()
  const found = entries.filter((entry) => titleOf(entry).toLowerCase().includes(wanted))
  const direction = TITLE_DIRECTIONS.get(sort) ?? null
  if (direction === null) return found
  return found.toSorted((one, other) => direction * titleOf(one).localeCompare(titleOf(other)))
}

type PageOfProps<T> = Pick<ListingPageParams, 'offset' | 'limit'> & { entries: readonly T[] }

// The entries of one page of a listing.
export const pageOf = <T>({ entries, offset, limit }: PageOfProps<T>): T[] =>
  entries.slice(offset, offset + limit)

type CountsOfProps = { media: readonly MediaItem[]; sagas: number }

// What `GET /api/libraries/:id/counts` answers for the videos a library holds.
export const countsOf = ({ media, sagas }: CountsOfProps): LibraryCounts => ({
  inProgress: media.filter(({ position }) => position > 0).length,
  favourites: media.filter(({ favourite }) => favourite).length,
  sagas,
  duplicates: 0,
  finished: media.filter(({ watched }) => watched).length,
})

// The second episode's intro, in seconds, as a chapter of its file would name it.
export const FIXTURE_INTRO = { start: 5, end: 20 } as const

const NO_MARKERS = { intro: null, credits: null, chapters: [] } as const satisfies MediaMarkers

const INTRO_MARKERS = {
  ...NO_MARKERS,
  intro: {
    kind: MARKER_KINDS.intro,
    ...FIXTURE_INTRO,
    source: MARKER_SOURCES.chapter,
    confidence: 1,
  },
} as const satisfies MediaMarkers

// What `GET /api/media/:id/markers` answers: the second episode has an intro, and nothing else has any.
export const markersOf = (mediaId: number): MediaMarkers =>
  mediaId === FIXTURE_MEDIA.secondEpisode ? INTRO_MARKERS : NO_MARKERS

type NextOfProps = MediaOfProps

// What plays after a title in any session: the show's second episode after its first, else nothing.
export const nextOf = ({ media, mediaId }: NextOfProps): MediaItem | null =>
  mediaId === FIXTURE_MEDIA.firstEpisode ? (media.get(FIXTURE_MEDIA.secondEpisode) ?? null) : null

// The show and its season, whose episodes a shuffle deals.
const SHUFFLED_ITEMS: ReadonlySet<number> = new Set([FIXTURE_ITEMS.show, FIXTURE_ITEMS.season])

type DealtForProps = Pick<MediaOfProps, 'media'> & { itemId: number }

/**
 * What `GET /api/items/:id/shuffle` deals for the show or its season: its episodes last first, so
 * a test can tell a shuffle's order from the season's own. Null for any other item.
 */
export const dealtFor = ({ media, itemId }: DealtForProps): MediaItem[] | null =>
  SHUFFLED_ITEMS.has(itemId)
    ? [FIXTURE_MEDIA.secondEpisode, FIXTURE_MEDIA.firstEpisode].flatMap((mediaId) => {
        const found = media.get(mediaId)
        return found === undefined ? [] : [found]
      })
    : null
