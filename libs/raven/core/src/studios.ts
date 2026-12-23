import {
  type ItemSummary,
  type MediaItem,
  SORT_DIRECTIONS,
  type SortDirection,
  type Studio,
  type StudioMark,
  type StudioTitles,
  isSortDirection,
} from '@/contract'
import { type AppPath, libraryTabPath } from '@/itemLinks'
import { plural } from '@/plural'
import { isRecord } from '@/schema'
import { shuffleChoices, shuffled } from '@/shuffle'

// The tab of a library's page its studios sit on, as its address names it.
export const STUDIOS_TAB = 'studios'

// The route parameter that names a studio.
export const STUDIO_PARAM = 'key'

// Where every studio is listed, and where one's page is, as a router declares them.
export const STUDIO_PATHS = {
  all: '/studios',
  studio: `/studios/:${STUDIO_PARAM}`,
  libraryStudio: `/libraries/:id/${STUDIOS_TAB}/:${STUDIO_PARAM}`,
} as const satisfies Record<string, AppPath>

type StudiosPathProps = { libraryId: number | null }

// The wall of studios: a library's own, on its Studios tab, or every library's.
export const studiosPath = ({ libraryId }: StudiosPathProps): AppPath =>
  libraryId === null ? STUDIO_PATHS.all : libraryTabPath({ libraryId, tab: STUDIOS_TAB })

type StudioPathProps = StudiosPathProps & { studioKey: string }

// A studio's page, with the titles of library `libraryId` alone when it names one.
export const studioPath = ({ studioKey, libraryId }: StudioPathProps): AppPath =>
  `${studiosPath({ libraryId })}/${encodeURIComponent(studioKey)}`

// What the studios are put in order by: how many titles each has here, or its name.
export const STUDIO_SORT_FIELDS = { titles: 'titles', name: 'name' } as const

export type StudioSortField = (typeof STUDIO_SORT_FIELDS)[keyof typeof STUDIO_SORT_FIELDS]

export const isStudioSortField = (value: unknown): value is StudioSortField =>
  Object.values(STUDIO_SORT_FIELDS).some((field) => field === value)

export type StudioSort = { field: StudioSortField; direction: SortDirection }

// Whether `value` is an order the studios can be in, as one a device kept may no longer be.
export const isStudioSort = (value: unknown): value is StudioSort =>
  isRecord(value) && isStudioSortField(value.field) && isSortDirection(value.direction)

// The way each order starts: the most titles first, and A to Z.
const STARTING_DIRECTIONS = {
  [STUDIO_SORT_FIELDS.titles]: SORT_DIRECTIONS.descending,
  [STUDIO_SORT_FIELDS.name]: SORT_DIRECTIONS.ascending,
} as const satisfies Record<StudioSortField, SortDirection>

// A sort by `field`, the way that field starts.
export const startingStudioSort = (field: StudioSortField): StudioSort => ({
  field,
  direction: STARTING_DIRECTIONS[field],
})

export const DEFAULT_STUDIO_SORT: StudioSort = startingStudioSort(STUDIO_SORT_FIELDS.titles)

type StudioCounts = Pick<Studio, 'shows' | 'movies'>

const titlesOf = ({ shows, movies }: StudioCounts): number => shows + movies

const byName = (a: Studio, b: Studio): number => a.name.localeCompare(b.name)

const COMPARE = {
  [STUDIO_SORT_FIELDS.titles]: (a: Studio, b: Studio): number => titlesOf(a) - titlesOf(b),
  [STUDIO_SORT_FIELDS.name]: byName,
} as const satisfies Record<StudioSortField, (a: Studio, b: Studio) => number>

type SortStudiosProps = { studios: readonly Studio[]; sort: StudioSort }

// The studios in order; those with as many titles as each other go by name, A to Z, either way.
export const sortStudios = ({ studios, sort }: SortStudiosProps): Studio[] => {
  const way = sort.direction === SORT_DIRECTIONS.ascending ? 1 : -1
  return studios.toSorted((a, b) => way * COMPARE[sort.field](a, b) || byName(a, b))
}

/**
 * A studio's name as it is told apart and searched by: letters and digits alone, with no case or
 * accent, so "a24" and "Pathe" find what they mean. The plus stays: Paramount+ is not Paramount.
 */
export const plainStudioName = (text: string): string =>
  text
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}+]+/gu, '')

type SearchStudiosProps = { studios: readonly Studio[]; query: string }

// The studios with `query` in their name, all of them for an empty one.
export const searchStudios = ({ studios, query }: SearchStudiosProps): Studio[] => {
  const asked = plainStudioName(query)
  return studios.filter(({ name }) => plainStudioName(name).includes(asked))
}

type StudioNeighboursProps = { studios: readonly Studio[]; studioKey: string }

export type StudioNeighbours = { previous: Studio; next: Studio }

// The studios either side of one, the last leading round to the first; null when there is no other.
export const studioNeighbours = ({
  studios,
  studioKey,
}: StudioNeighboursProps): StudioNeighbours | null => {
  const index = studios.findIndex(({ key }) => key === studioKey)
  const previous = studios.at(index - 1)
  const next = studios[(index + 1) % studios.length]
  if (index < 0 || studios.length < 2 || !previous || !next) return null
  return { previous, next }
}

// The most studios a studio's page lists at its foot; the wall has the rest.
const STRIP_MOST = 20

// The studios at the foot of one's page: the first in order, with it in the last place when it comes after them all.
export const studioStrip = ({ studios, studioKey }: StudioNeighboursProps): Studio[] => {
  const first = studios.slice(0, STRIP_MOST)
  if (first.some(({ key }) => key === studioKey)) return first
  return [...first.slice(0, STRIP_MOST - 1), ...studios.filter(({ key }) => key === studioKey)]
}

type TitleStudioProps = {
  // The studios behind the title, its main one first.
  studios: readonly StudioMark[]
  // The studio whose page the title was opened from; null for none.
  behind: Studio['key'] | null
}

/**
 * The one studio a title's page speaks of: the one it was opened from, when the title is among its
 * own, else the first behind it; null when none is known.
 */
export const titleStudio = ({ studios, behind }: TitleStudioProps): StudioMark | null =>
  studios.find(({ key }) => key === behind) ?? studios[0] ?? null

// How many of a studio's other titles a title's page shows; the studio's own page has them all.
const ALSO_FROM_MOST = 8

type AlsoFromStudioProps = { titles: StudioTitles; itemId: ItemSummary['id'] }

// A few more of a studio's titles for the page of one of them, its shows before its movies, that one left out.
export const alsoFromStudio = ({ titles, itemId }: AlsoFromStudioProps): StudioTitles => {
  const shows = titles.shows.filter(({ show }) => show.id !== itemId).slice(0, ALSO_FROM_MOST)
  const movies = titles.movies
    .filter(({ item }) => (item?.id ?? null) !== itemId)
    .slice(0, ALSO_FROM_MOST - shows.length)
  return { ...titles, shows, movies }
}

// "38 shows and 14 movies", naming only what there is.
export const studioCounts = ({ shows, movies }: StudioCounts): string =>
  [
    ...(shows > 0 ? [STUDIOS_COPY.showCount(shows)] : []),
    ...(movies > 0 ? [STUDIOS_COPY.movieCount(movies)] : []),
  ].join(STUDIOS_COPY.and)

// What of a studio's there is to play: the next episode of each show, then its movies.
const studioChoices = ({ shows, movies }: StudioTitles): MediaItem[] =>
  shuffleChoices({ shows, files: movies })

// Whether anything of a studio's is left to play.
export const canPlayStudio = (titles: StudioTitles): boolean => studioChoices(titles).length > 0

type PickFromStudioProps = { titles: StudioTitles; roll?: () => number }

// Something of a studio's to play, at random: a movie, or the next episode of a show; null when nothing is left to.
export const pickFromStudio = ({ titles, roll }: PickFromStudioProps): MediaItem | null =>
  shuffled({ items: studioChoices(titles), roll })[0] ?? null

// A studio's titles as items, its shows before its movies.
export const studioItems = ({ shows, movies }: StudioTitles): ItemSummary[] => [
  ...shows.map(({ show }) => show),
  ...movies.flatMap(({ item }) => item ?? []),
]

// What every app says about studios.
export const STUDIOS_COPY = {
  title: 'Studios',
  noun: 'studio',
  search: 'Search studios',
  sort: 'Sort',
  sortFields: {
    [STUDIO_SORT_FIELDS.titles]: 'Titles',
    [STUDIO_SORT_FIELDS.name]: 'Name',
  } as const satisfies Record<StudioSortField, string>,
  directions: {
    [STUDIO_SORT_FIELDS.titles]: {
      [SORT_DIRECTIONS.ascending]: 'Fewest first',
      [SORT_DIRECTIONS.descending]: 'Most first',
    },
    [STUDIO_SORT_FIELDS.name]: {
      [SORT_DIRECTIONS.ascending]: 'A to Z',
      [SORT_DIRECTIONS.descending]: 'Z to A',
    },
  } as const satisfies Record<StudioSortField, Record<SortDirection, string>>,
  noMatch: (query: string) => `No studio here matches "${query}".`,
  clearSearch: 'Clear the search',
  empty: 'No studios yet. They appear once movies and shows are matched.',
  allStudios: 'All studios',
  close: 'Close',
  playSomething: 'Play something',
  shows: 'Shows',
  movies: 'Movies',
  showCount: (n: number) => plural({ n, one: 'show', many: 'shows' }),
  movieCount: (n: number) => plural({ n, one: 'movie', many: 'movies' }),
  and: ' and ',
  changeStudio: 'Change studio',
  previous: (name: string) => `Previous studio, ${name}`,
  next: (name: string) => `Next studio, ${name}`,
  moreFrom: 'More from',
  moreFromStudio: (name: string) => `More from ${name}`,
  alsoFrom: (name: string) => `Also from ${name}`,
  backTo: 'Back to',
  backToStudio: (name: string) => `Back to ${name}`,
} as const
