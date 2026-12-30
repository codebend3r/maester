import { Inject, Injectable } from '@nestjs/common'
import {
  type FilterChoice,
  LISTING_FILTERS,
  type ListingFacets,
  type ListingFacts,
  type ListingFilter,
  type ListingFilters,
  MEDIA_SORTS,
  type MediaItem,
  type MediaListParams,
  RESOLUTIONS,
  type RatingSource,
  SCORE_FLOORS,
  WATCHED_FILTERS,
  WATCHED_FILTER_LABELS,
  scoreFloorLabel,
  unmetFilters,
} from '@raven/core'
import { ListingFactsReader } from '@/media/listingFacts'
import { type ListingAsked, ListingOrders, type OrderedShow } from '@/media/listingOrders'
import { MediaRepository } from '@/media/mediaRepository'
import type { AccountKey } from '@/media/viewingAccountKeys'

type FilteredLibrary = {
  libraryId: number
  // Whether its listing is of shows, a TV library's, or of videos.
  isShows: boolean
  filters: ListingFilters
  account: AccountKey
}

// A listing as it is asked for, which names no filters with nothing picked, and whose viewing they go by.
export type FilteredListing = ListingAsked &
  Pick<FilteredLibrary, 'account'> &
  Pick<MediaListParams, 'filters'>

type KeptProps<T> = Pick<FilteredLibrary, 'isShows'> & {
  asked: FilteredListing
  entries: readonly T[]
  idOf: (entry: T) => number
}

type FacetsOf = FilteredLibrary & { search: string; source: RatingSource }

type Tally = Record<ListingFilter, Map<string, number>>

type Choice = Pick<FilterChoice, 'value' | 'label'>

type ChoicesOfProps = {
  // Every value of each filter the searched listing holds.
  held: Record<ListingFilter, ReadonlySet<string>>
  studioNames: ReadonlyMap<string, string>
  source: RatingSource
}

type HeldAmongProps = { choices: readonly Choice[]; held: ReadonlySet<string> }

const heldAmong = ({ choices, held }: HeldAmongProps): Choice[] =>
  choices.filter(({ value }) => held.has(value))

const byLabel = (a: Choice, b: Choice): number => a.label.localeCompare(b.label)

const named = (value: string): Choice => ({ value, label: value })

// What each filter offers, in the one order its menu keeps whatever is picked.
const choicesOf = ({
  held,
  studioNames,
  source,
}: ChoicesOfProps): Record<ListingFilter, Choice[]> => ({
  [LISTING_FILTERS.watched]: Object.values(WATCHED_FILTERS).map((value) => ({
    value,
    label: WATCHED_FILTER_LABELS[value],
  })),
  [LISTING_FILTERS.genre]: [...held.genre].map(named).toSorted(byLabel),
  [LISTING_FILTERS.decade]: [...held.decade]
    .toSorted((a, b) => Number(b) - Number(a))
    .map((value) => ({ value, label: `${value}s` })),
  [LISTING_FILTERS.resolution]: heldAmong({
    choices: Object.values(RESOLUTIONS).toReversed().map(named),
    held: held.resolution,
  }),
  [LISTING_FILTERS.score]: heldAmong({
    choices: SCORE_FLOORS.map((floor) => ({
      value: String(floor),
      label: scoreFloorLabel({ floor, source }),
    })),
    held: held.score,
  }),
  [LISTING_FILTERS.studio]: [...held.studio]
    .map((value) => ({ value, label: studioNames.get(value) ?? value }))
    .toSorted(byLabel),
})

const EVERY_FILTER = Object.values(LISTING_FILTERS)

type ByFilterProps<T> = { of: (filter: ListingFilter) => T }

const byFilter = <T>({ of }: ByFilterProps<T>): Record<ListingFilter, T> => ({
  [LISTING_FILTERS.watched]: of(LISTING_FILTERS.watched),
  [LISTING_FILTERS.genre]: of(LISTING_FILTERS.genre),
  [LISTING_FILTERS.decade]: of(LISTING_FILTERS.decade),
  [LISTING_FILTERS.resolution]: of(LISTING_FILTERS.resolution),
  [LISTING_FILTERS.score]: of(LISTING_FILTERS.score),
  [LISTING_FILTERS.studio]: of(LISTING_FILTERS.studio),
})

type TallyOfProps = { titles: readonly ListingFacts[]; filters: ListingFilters }

/**
 * How many titles each value would list. A title every filter lets through counts for all of its
 * values, and one a single filter keeps out counts for that filter's alone, since picking one of
 * its values there is all it wants.
 */
const tallyOf = ({ titles, filters }: TallyOfProps): Tally => {
  const tally: Tally = byFilter({ of: () => new Map() })
  titles.forEach((facts) => {
    const unmet = unmetFilters({ facts, filters })
    if (unmet.length > 1) return
    const counted = unmet.length === 0 ? EVERY_FILTER : unmet
    counted.forEach((filter) =>
      facts[filter].forEach((value) =>
        tally[filter].set(value, (tally[filter].get(value) ?? 0) + 1),
      ),
    )
  })
  return tally
}

// A library's listing narrowed to the titles its filters let through, and how many each would list.
@Injectable()
export class ListingFilterer {
  constructor(
    @Inject(ListingFactsReader) private readonly facts: ListingFactsReader,
    @Inject(ListingOrders) private readonly orders: ListingOrders,
    @Inject(MediaRepository) private readonly media: MediaRepository,
  ) {}

  // The ids of a library's videos its filters keep, in the order asked.
  mediaIds(asked: FilteredListing): readonly number[] {
    return this.kept({
      asked,
      isShows: false,
      entries: this.orders.mediaIds(asked),
      idOf: (id) => id,
    })
  }

  // A library's shows its filters keep, in the order asked.
  shows(asked: FilteredListing): readonly OrderedShow[] {
    return this.kept({
      asked,
      isShows: true,
      entries: this.orders.shows(asked),
      idOf: ({ id }) => id,
    })
  }

  // A TV library's files no show was found for; none once filtered, since nothing is known of them to filter by.
  unmatched({ libraryId, search, account, filters }: FilteredListing): MediaItem[] {
    return filters === undefined ? this.media.listUnmatched({ libraryId, search, account }) : []
  }

  // What a listing can be narrowed by, and how many titles each value would list.
  facets({ search, source, filters, ...library }: FacetsOf): ListingFacets {
    const { titles, studioNames } = this.facts.read(library)
    const asked = { libraryId: library.libraryId, search, sort: MEDIA_SORTS.title }
    const ids = library.isShows
      ? this.orders.shows(asked).map(({ id }) => id)
      : this.orders.mediaIds(asked)
    const listed = ids.flatMap((id) => titles.get(id) ?? [])
    const tally = tallyOf({ titles: listed, filters })
    const choices = choicesOf({
      held: byFilter({ of: (filter) => new Set(listed.flatMap((facts) => facts[filter])) }),
      studioNames,
      source,
    })
    return {
      whole: listed.length,
      total: listed.filter((facts) => unmetFilters({ facts, filters }).length === 0).length,
      filters: EVERY_FILTER.map((filter) => ({
        filter,
        choices: choices[filter].map((choice) => ({
          ...choice,
          count: tally[filter].get(choice.value) ?? 0,
        })),
      })).filter(({ choices: offered }) => offered.length > 0),
    }
  }

  private kept<T>({ asked, isShows, entries, idOf }: KeptProps<T>): readonly T[] {
    const { libraryId, account, filters } = asked
    if (filters === undefined) return entries
    const { titles } = this.facts.read({ libraryId, account, isShows })
    return entries.filter((entry) => {
      const facts = titles.get(idOf(entry))
      return facts !== undefined && unmetFilters({ facts, filters }).length === 0
    })
  }
}
