import {
  type MediaItem,
  type PosterEntry,
  SORT_DIRECTIONS,
  type SortDirection,
  reversedDirection,
  sortTitle,
} from '@raven/core'

// What In progress can be sorted by.
export const IN_PROGRESS_SORTS = { watched: 'watched', title: 'title', left: 'left' } as const

export type InProgressSort = (typeof IN_PROGRESS_SORTS)[keyof typeof IN_PROGRESS_SORTS]

export type InProgressOrder = { sort: InProgressSort; direction: SortDirection }

// The way each sort runs as it is picked.
const STARTING_DIRECTIONS = {
  [IN_PROGRESS_SORTS.watched]: SORT_DIRECTIONS.descending,
  [IN_PROGRESS_SORTS.title]: SORT_DIRECTIONS.ascending,
  [IN_PROGRESS_SORTS.left]: SORT_DIRECTIONS.ascending,
} as const satisfies Record<InProgressSort, SortDirection>

export const startingInProgressOrder = (sort: InProgressSort): InProgressOrder => ({
  sort,
  direction: STARTING_DIRECTIONS[sort],
})

export const reversedInProgressOrder = ({ sort, direction }: InProgressOrder): InProgressOrder => ({
  sort,
  direction: reversedDirection(direction),
})

// The words a video sorts under: its show's name, else its own.
const nameOf = ({ item, fileName }: MediaItem): string =>
  sortTitle(item?.show?.title ?? item?.title ?? fileName)

const secondsLeftOf = ({ duration, position }: MediaItem): number =>
  Math.max(0, (duration ?? 0) - (position ?? 0))

type Comparison = (a: PosterEntry, b: PosterEntry) => number

// How each sort compares two videos running up; the server lists the last watched first, so that one's place says it all.
const COMPARISONS = {
  [IN_PROGRESS_SORTS.title]: (a, b) => nameOf(a.media).localeCompare(nameOf(b.media)),
  [IN_PROGRESS_SORTS.left]: (a, b) => secondsLeftOf(a.media) - secondsLeftOf(b.media),
} as const satisfies Partial<Record<InProgressSort, Comparison>>

type InOrderProps = { entries: readonly PosterEntry[]; order: InProgressOrder }

// What is in progress in `order`, from the server's own: the last watched first.
export const inProgressInOrder = ({ entries, order }: InOrderProps): PosterEntry[] => {
  const { sort, direction } = order
  const isUp = direction === SORT_DIRECTIONS.ascending
  if (sort === IN_PROGRESS_SORTS.watched) return isUp ? entries.toReversed() : [...entries]
  const compare = COMPARISONS[sort]
  return entries.toSorted((a, b) => (isUp ? compare(a, b) : compare(b, a)))
}
