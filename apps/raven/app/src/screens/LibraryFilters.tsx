import {
  type Library as LibraryRecord,
  type ListingFacets,
  type ListingFilters,
  listsShows,
  pickedCount,
  plural,
} from '@raven/core'
import { useQuery } from '@tanstack/react-query'

import { FilterFold, canFilter } from '@/layouts'
import type { AppQueries } from '@/queries/useAppQueries'
import { LIBRARY_COPY } from '@/screens/copy'

// What a page is narrowed to, and the way to change it, which last as long as the library is open.
export type Narrowing = {
  filters: ListingFilters
  onFilter: (filters: ListingFilters) => void
}

type UseListingFacetsProps = {
  queries: AppQueries['queries']
  library: LibraryRecord
  search: string
  filters: ListingFilters
}

/**
 * What a library can be narrowed by, with how many titles each choice would list; null until it is
 * read, from a server too old to say, and on a device whose layouts draw no filters, which never asks.
 */
export const useListingFacets = ({
  queries,
  library,
  search,
  filters,
}: UseListingFacetsProps): ListingFacets | null => {
  const facets = useQuery({
    ...queries.listingFacetsQuery({ libraryId: library.id, search, filters }),
    enabled: canFilter,
  })
  return facets.data ?? null
}

// What a library's titles are called: its shows, or its videos.
const titlesOf = (library: LibraryRecord) =>
  listsShows(library.settings.kind) ? LIBRARY_COPY.shows : LIBRARY_COPY.videos

type NarrowedLineOfProps = {
  library: LibraryRecord
  facets: ListingFacets | null
  filters: ListingFilters
}

// How much of the library its filters leave, beside its name: "13 of 214 shows"; null with none picked.
export const narrowedLineOf = ({ library, facets, filters }: NarrowedLineOfProps): string | null =>
  facets === null || pickedCount(filters) === 0
    ? null
    : LIBRARY_COPY.narrowed({
        total: facets.total,
        whole: plural({ n: facets.whole, ...titlesOf(library) }),
      })

type LibraryFilterProps = Narrowing & {
  library: LibraryRecord
  facets: ListingFacets | null
}

export const LibraryFilter = ({ library, facets, filters, onFilter }: LibraryFilterProps) => (
  <FilterFold
    facets={facets}
    filters={filters}
    match={
      facets === null
        ? null
        : LIBRARY_COPY.match({
            n: facets.total,
            titles: plural({ n: facets.total, ...titlesOf(library) }),
          })
    }
    onChange={onFilter}
  />
)
