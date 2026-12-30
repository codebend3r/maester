import {
  type JumpScale,
  LIBRARY_VIEWS,
  type Library,
  type LibrarySettings,
  type ListingFilters,
  type MediaItem,
  jumpScale,
  listingPageOffset,
  listingSlotsOf,
  listsShows,
} from '@raven/core'
import { useQueries, useQuery } from '@tanstack/react-query'

import type { Listing } from '@/queries/libraryGrid'
import { indexScaleOf, pagesShownOf } from '@/queries/libraryPages'
import type { AppQueries } from '@/queries/useAppQueries'

type UseLibraryListingProps = {
  queries: AppQueries['queries']
  library: Library
  settings: LibrarySettings
  search: string
  filters: ListingFilters
  seed: number
  // The keys of the cards on or near the screen, as the grid last said; null before it has.
  shown: readonly string[] | null
}

/**
 * A library's listing as the grid draws it. `entries` is how many it holds (a TV library's
 * shows, any other's videos) and `unmatched` a TV library's files no show was found for.
 */
export type LibraryListing = {
  listing: Listing | null
  entries: number | null
  unmatched: readonly MediaItem[]
  jump: JumpScale | null
  error: Error | null
  // While a new search or sort is read, the last one's answer stands in for it.
  isStandIn: boolean
}

type PagesReadProps<Entry> = {
  // The pages asked for, by their number.
  pages: readonly number[]
  // What each of them holds, in the same order, once it is read.
  read: readonly (readonly Entry[] | undefined)[]
}

// The pages read so far, by their number.
const pagesRead = <Entry>({ pages, read }: PagesReadProps<Entry>) =>
  new Map(
    pages.flatMap((page, at) => {
      const entries = read[at]
      return entries === undefined ? [] : [[page, entries] as const]
    }),
  )

/**
 * What the library holds, read a page at a time: the listing's index first (how many it holds,
 * its jump strip, a TV library's unmatched files), then only the pages holding the cards on or
 * near the screen, so nothing past them is asked for. The grouped view cuts the whole listing
 * into buckets, so it alone reads it whole. The server searches, sorts and deals, as for the web.
 */
export const useLibraryListing = ({
  queries,
  library,
  settings,
  search,
  filters,
  seed,
  shown,
}: UseLibraryListingProps): LibraryListing => {
  const isShowList = listsShows(settings.kind)
  const isWhole = !isShowList && settings.view === LIBRARY_VIEWS.grouped
  const asked = { libraryId: library.id, search, sort: settings.sort, filters }
  const whole = useQuery({ ...queries.mediaListQuery({ ...asked, seed }), enabled: isWhole })
  const mediaIndex = useQuery({
    ...queries.mediaIndexQuery(asked),
    enabled: !isShowList && !isWhole,
  })
  const showIndex = useQuery({ ...queries.showIndexQuery(asked), enabled: isShowList })
  const index = isShowList ? showIndex : mediaIndex
  const total = index.data?.total ?? null
  // A stand-in's count is the last listing's, so no page is asked for by it.
  const pages = index.isPlaceholderData ? [] : pagesShownOf({ keys: shown, total })
  const pageOf = (page: number) => ({ ...asked, seed, offset: listingPageOffset(page) })
  const mediaPages = useQueries({
    queries: isShowList || isWhole ? [] : pages.map((page) => queries.mediaPageQuery(pageOf(page))),
  })
  const showPages = useQueries({
    queries: isShowList ? pages.map((page) => queries.showPageQuery(pageOf(page))) : [],
  })

  if (isWhole) {
    const files = whole.data ?? null
    return {
      listing: files === null ? null : { shows: [], files },
      entries: files?.length ?? null,
      unmatched: [],
      jump:
        files === null || files.length === 0
          ? null
          : jumpScale({ sort: settings.sort, files, source: settings.ratingsSource }),
      error: whole.error,
      isStandIn: whole.isPlaceholderData,
    }
  }

  const unmatched = showIndex.data?.unmatched ?? []
  const listing = ((): Listing | null => {
    if (total === null) return null
    if (isShowList) {
      const read = showPages.map(({ data }) => data?.shows)
      return {
        shows: listingSlotsOf({ total, pages: pagesRead({ pages, read }), waiting: () => null }),
        files: unmatched,
      }
    }
    const read = mediaPages.map(({ data }) => data?.items)
    return {
      shows: [],
      files: listingSlotsOf({ total, pages: pagesRead({ pages, read }), waiting: () => null }),
    }
  })()
  const strip = index.data?.jumps ?? null
  return {
    listing,
    entries: total,
    unmatched,
    jump:
      strip === null || total === null || total + unmatched.length === 0
        ? null
        : indexScaleOf({ strip, total, unmatched }),
    error: index.error,
    isStandIn: index.isPlaceholderData,
  }
}
