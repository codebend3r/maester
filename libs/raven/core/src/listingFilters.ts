import {
  LISTING_FILTERS,
  type ListingFilter,
  type ListingFilters,
  type RatingSource,
  WATCHED_FILTERS,
  type WatchedFilter,
  isListingFilters,
} from '@/contract'
import { SCORE_WRITING } from '@/items'
import { isString } from '@/schema'

export const LISTING_FILTER_LABELS = {
  [LISTING_FILTERS.watched]: 'Watched',
  [LISTING_FILTERS.genre]: 'Genre',
  [LISTING_FILTERS.decade]: 'Decade',
  [LISTING_FILTERS.resolution]: 'Resolution',
  [LISTING_FILTERS.score]: 'Score',
  [LISTING_FILTERS.studio]: 'Studio',
} as const satisfies Record<ListingFilter, string>

export const WATCHED_FILTER_LABELS = {
  [WATCHED_FILTERS.unwatched]: 'Unwatched',
  [WATCHED_FILTERS.inProgress]: 'In progress',
  [WATCHED_FILTERS.finished]: 'Finished',
} as const satisfies Record<WatchedFilter, string>

// The scores a listing can be held to, in whole points out of 10, the highest first.
export const SCORE_FLOORS = [9, 8, 7, 6, 5] as const

const SCORE_FLOOR_COPY = { andUp: (score: string) => `${score} and up` } as const

type ScoreFloorLabelProps = { floor: (typeof SCORE_FLOORS)[number]; source: RatingSource }

// A score and everything over it, as its source writes scores: "8 and up", "80% and up".
export const scoreFloorLabel = ({ floor, source }: ScoreFloorLabelProps): string => {
  const { unit, span } = SCORE_WRITING[source]
  return SCORE_FLOOR_COPY.andUp(`${span(floor)[0]}${unit ?? ''}`)
}

// What a title answers each filter with: every value of it the title has.
export type ListingFacts = Readonly<Record<ListingFilter, readonly string[]>>

const EVERY_FILTER = Object.values(LISTING_FILTERS)

type PickedOfProps = { filters: ListingFilters; filter: ListingFilter }

// What is picked of one filter, nothing when it is left alone.
export const pickedOf = ({ filters, filter }: PickedOfProps): readonly string[] =>
  filters[filter] ?? []

type UnmetFiltersProps = { facts: ListingFacts; filters: ListingFilters }

// The filters that keep a title out of the listing; none for a title it lists.
export const unmetFilters = ({ facts, filters }: UnmetFiltersProps): ListingFilter[] =>
  EVERY_FILTER.filter((filter) => {
    const picked = pickedOf({ filters, filter })
    return picked.length > 0 && !picked.some((value) => facts[filter].includes(value))
  })

// How many values are picked across every filter.
export const pickedCount = (filters: ListingFilters): number =>
  EVERY_FILTER.reduce((count, filter) => count + pickedOf({ filters, filter }).length, 0)

type FilterToggledProps = { filters: ListingFilters; filter: ListingFilter; value: string }

// `filters` with `value` picked, or no longer picked when it was.
export const filterToggled = ({ filters, filter, value }: FilterToggledProps): ListingFilters => {
  const picked = pickedOf({ filters, filter })
  return {
    ...filters,
    [filter]: picked.includes(value)
      ? picked.filter((other) => other !== value)
      : [...picked, value],
  }
}

// The query key a listing's filters ride under.
export const FILTERS_PARAM = 'filters'

type Narrowed = { filters?: ListingFilters }

/**
 * What a listing is narrowed to, to spread into what names it: the filters with something picked,
 * each one's values in one order, so the same picks are always the same; nothing with none picked.
 */
export const narrowedBy = (filters: ListingFilters = {}): Narrowed =>
  pickedCount(filters) === 0
    ? {}
    : {
        filters: Object.fromEntries(
          EVERY_FILTER.flatMap((filter) => {
            const picked = pickedOf({ filters, filter })
            return picked.length === 0 ? [] : [[filter, picked.toSorted()] as const]
          }),
        ),
      }

// A listing's filters as its query string carries them; nothing at all with none picked.
export const filtersParams = (filters: ListingFilters): Record<string, string> => {
  const narrowed = narrowedBy(filters)
  return narrowed.filters === undefined ? {} : { [FILTERS_PARAM]: JSON.stringify(narrowed.filters) }
}

const parsed = (text: string): unknown => {
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

// The filters a query value holds, or none for anything else.
export const filtersFrom = (value: unknown): ListingFilters => {
  const filters = isString(value) ? parsed(value) : null
  return isListingFilters(filters) ? filters : {}
}
