import { spyOn } from 'bun:test'
import {
  type JumpStrip,
  LISTING_PAGE,
  type ListingIndex,
  type MediaItem,
  type MediaPage,
  MEDIA_SORTS,
  type MediaSort,
  RATING_SOURCES,
  type SeasonEntry,
  type SeasonPage,
  type ShowEntry,
  type ShowListingIndex,
  type ShowPage,
  jumpScale,
  jumpStripOf,
  mediaEntryKey,
  showEntryKey,
} from '@raven/core'
import { api } from '@/lib/api'

type StripOfProps = { sort: MediaSort; shows?: readonly ShowEntry[]; files: readonly MediaItem[] }

// The strip a server answers for entries in the order given: each mark with the place of its first entry.
const stripOf = ({ sort, shows = [], files }: StripOfProps): JumpStrip | null => {
  const scale = jumpScale({ sort, shows, files, source: RATING_SOURCES.tmdb })
  const order = [...shows.map((entry) => showEntryKey(entry.show)), ...files.map(mediaEntryKey)]
  return scale && jumpStripOf({ scale, order })
}

type MediaIndexOfProps = { items: readonly MediaItem[]; sort?: MediaSort }

// The index a server answers for a library whose listing is `items`, in that order.
export const mediaIndexOf = ({
  items,
  sort = MEDIA_SORTS.title,
}: MediaIndexOfProps): ListingIndex => ({
  total: items.length,
  jumps: stripOf({ sort, files: items }),
})

type PageProps = { offset?: number; limit?: number }

type MediaPageOfProps = PageProps & { items: readonly MediaItem[] }

// The page of `items` a server answers from `offset`.
export const mediaPageOf = ({
  items,
  offset = 0,
  limit = LISTING_PAGE.size,
}: MediaPageOfProps): MediaPage => ({
  total: items.length,
  items: items.slice(offset, offset + limit),
})

type ShowIndexOfProps = {
  shows: readonly ShowEntry[]
  unmatched?: MediaItem[]
  sort?: MediaSort
}

// The index a server answers for a TV library listing `shows`, then the files no show was found for.
export const showIndexOf = ({
  shows,
  unmatched = [],
  sort = MEDIA_SORTS.title,
}: ShowIndexOfProps): ShowListingIndex => ({
  total: shows.length,
  jumps: stripOf({ sort, shows, files: unmatched }),
  unmatched,
})

type ShowPageOfProps = PageProps & { shows: readonly ShowEntry[] }

// The page of `shows` a server answers from `offset`.
export const showPageOf = ({
  shows,
  offset = 0,
  limit = LISTING_PAGE.size,
}: ShowPageOfProps): ShowPage => ({
  total: shows.length,
  shows: shows.slice(offset, offset + limit),
})

type SeasonPageOfProps = PageProps & { seasons: readonly SeasonEntry[] }

// The page of `seasons` a server answers from `offset`.
const seasonPageOf = ({
  seasons,
  offset = 0,
  limit = LISTING_PAGE.size,
}: SeasonPageOfProps): SeasonPage => ({
  total: seasons.length,
  seasons: seasons.slice(offset, offset + limit),
})

/**
 * Spies on the reads a library's paged listing makes, its videos' index and
 * pages, its shows' and its seasons' pages, for a test to answer with `answerListings`.
 */
export const spyOnListings = () => ({
  mediaIndex: spyOn(api, 'getMediaIndex'),
  mediaPage: spyOn(api, 'listMediaPage'),
  showIndex: spyOn(api, 'getShowIndex'),
  showPage: spyOn(api, 'listShowPage'),
  seasonPage: spyOn(api, 'listSeasonPage'),
})

export type ListingSpies = ReturnType<typeof spyOnListings>

type AnswerListingsProps = {
  spies: ListingSpies
  // The library's videos, or a TV library's episodes, in the order every sort lists them.
  items?: readonly MediaItem[]
  // A TV library's shows, then the files no show was found for.
  shows?: readonly ShowEntry[]
  unmatched?: MediaItem[]
  // A TV library's seasons.
  seasons?: readonly SeasonEntry[]
}

// Answers every paged read as a server holding these listings would, a page sliced from each.
export const answerListings = ({
  spies,
  items = [],
  shows = [],
  unmatched = [],
  seasons = [],
}: AnswerListingsProps): void => {
  spies.mediaIndex.mockImplementation(async ({ sort }) => mediaIndexOf({ items, sort }))
  spies.mediaPage.mockImplementation(async ({ offset, limit }) =>
    mediaPageOf({ items, offset, limit }),
  )
  spies.showIndex.mockImplementation(async ({ sort }) => showIndexOf({ shows, unmatched, sort }))
  spies.showPage.mockImplementation(async ({ offset, limit }) =>
    showPageOf({ shows, offset, limit }),
  )
  spies.seasonPage.mockImplementation(async ({ offset, limit }) =>
    seasonPageOf({ seasons, offset, limit }),
  )
}

// Puts every listing spy back as it was before the test.
export const resetListings = (spies: ListingSpies): void =>
  Object.values(spies).forEach((spy) => spy.mockReset())
