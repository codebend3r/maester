import { type FilmographyEntry, type Infer, oneOf, sortTitle } from '@raven/core'
import { type SortColumn, TABLE_SORT_DIRECTIONS, sortRows } from '@/lib/tableSort'

// What a person's films may be sorted by.
export const FILM_SORTS = {
  newest: 'newest',
  oldest: 'oldest',
  title: 'title',
  onRaven: 'onRaven',
} as const

export const isFilmSort = oneOf(Object.values(FILM_SORTS))

export type FilmSort = Infer<typeof isFilmSort>

const { asc, desc } = TABLE_SORT_DIRECTIONS

// A title with no date is still to come, so it sorts as the newest, as the server lists it.
const UNDATED = '9999'

const releasedOf = ({ released }: FilmographyEntry): string => released ?? UNDATED

// What each sort compares, and the one way it goes.
const COLUMNS: Record<FilmSort, SortColumn<FilmographyEntry>> = {
  [FILM_SORTS.newest]: { value: releasedOf, first: desc },
  [FILM_SORTS.oldest]: { value: releasedOf, first: asc },
  [FILM_SORTS.title]: { value: ({ title }) => sortTitle(title), first: asc },
  [FILM_SORTS.onRaven]: { value: ({ item }) => (item === null ? 0 : 1), first: desc },
}

type SortedFilmsProps = { entries: readonly FilmographyEntry[]; sort: FilmSort }

// A person's films in the order asked for; two that tie stay in the server's, newest first.
export const sortedFilms = ({ entries, sort }: SortedFilmsProps): FilmographyEntry[] =>
  sortRows({
    rows: entries,
    columns: COLUMNS,
    active: { key: sort, direction: COLUMNS[sort].first },
  })
