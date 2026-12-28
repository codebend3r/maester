import {
  type QueryKey,
  type UseQueryOptions,
  useQueries,
  useQuery,
  keepPreviousData,
  useQueryClient,
} from '@tanstack/react-query'
import {
  type JumpScale,
  type JumpStrip,
  LIBRARY_VIEWS,
  type LibrarySettings,
  MATCH_STATES,
  type MediaItem,
  type MediaSort,
  THUMBNAIL_STATES,
  jumpScale,
  listingPageOffset,
  listingPagesOf,
  listingSlotsOf,
  listsShows,
  matchTypeFor,
  mediaEntryKey,
  showEntryKey,
  stripScaleOf,
} from '@raven/core'
import { type QueryRead, keptRead } from '@raven/ui/headless'
import {
  mediaIndexQuery,
  mediaListQuery,
  mediaPageQuery,
  showIndexQuery,
  seasonPageQuery,
  showPageQuery,
} from '@/lib/queries'
import { useCanMatch } from '@/lib/useCanMatch'
import {
  type SlotWatch,
  WaitingSlot,
  isWaitingSlot,
  readEntries,
  slotEntryKey,
} from '@/lib/listingSlots'
import { useNearPages } from '@/lib/useNearPages'
import { NOTHING_LISTED, type Listing } from '@/pages/LibraryPage/libraryShape'
import { SHOW_LEVELS, type ShowLevel } from '@/lib/showLevels'
import { POLL_MS, anyPending, useMatchingPassDone } from '@/pages/LibraryPage/useMatchingPassDone'
import { useScanDone } from '@/pages/LibraryPage/useScanDone'

/**
 * How a listing is read: a page of shows, of seasons or of files at a time
 * as their places near the screen, or whole, for a grouped view, which needs
 * every file to build its buckets.
 */
const LISTING_READS = {
  shows: 'shows',
  seasons: 'seasons',
  files: 'files',
  whole: 'whole',
} as const

type ListingReadKind = (typeof LISTING_READS)[keyof typeof LISTING_READS]

type ReadKindOfProps = { settings: LibrarySettings; level: ShowLevel }

const readKindOf = ({ settings, level }: ReadKindOfProps): ListingReadKind => {
  if (level === SHOW_LEVELS.seasons) return LISTING_READS.seasons
  if (level === SHOW_LEVELS.shows) return LISTING_READS.shows
  return settings.view === LIBRARY_VIEWS.grouped ? LISTING_READS.whole : LISTING_READS.files
}

// What the page reads of a listing, however it is read.
export type ListingRead = {
  listing: QueryRead<Listing>
  // How many files the listing leaves to the Not matched tab: those of a TV library no show was found for.
  leftover: number
  // The strip down the side, each mark keyed to the card or stand-in it jumps to.
  scale: JumpScale | null
  // Why a page of the listing could not be read, while the rest of it stands.
  pageError: Error | null
  // Reads whatever of the listing is not read yet, at a viewer's asking, and answers all of it.
  readAll: () => Promise<Listing>
}

// A listing's entries as the page asks for them: its search, its order and the deal of a random one.
type ListingOptions = { libraryId: number; search: string; sort: MediaSort; seed: number }

type ReadProps = {
  listing: ListingOptions
  settings: LibrarySettings
  isEnabled: boolean
  canMatch: boolean
  near: ReadonlySet<number>
  watch: SlotWatch
}

type IsFillingProps = { canMatch: boolean; media: MediaItem }

// Whether a video is still being filled in: its frame grab on its way, or its match while TMDB answers.
const isFilling = ({ canMatch, media }: IsFillingProps): boolean =>
  media.thumbnail === THUMBNAIL_STATES.pending || (canMatch && media.match === MATCH_STATES.pending)

type PollDelayProps = { canMatch: boolean; files: readonly MediaItem[] }

// How soon a read is asked again: while anything in it is filling in, every `POLL_MS`.
const pollDelay = ({ canMatch, files }: PollDelayProps): number | false =>
  files.some((media) => isFilling({ canMatch, media })) ? POLL_MS : false

// What a listing's read hands back beside the read itself: the files read so far, listed or not, which the matching pass watches.
type ListingReadOfFiles = ListingRead & { files: readonly MediaItem[] }

// Each card's `data-entry` in the order the listing lays them out: its shows, then its files.
const entryKeysOf = ({ shows, files }: Listing): string[] => [
  ...shows.map((slot) => (isWaitingSlot(slot) ? slotEntryKey(slot.at) : showEntryKey(slot.show))),
  ...files.map((slot) =>
    isWaitingSlot(slot) ? slotEntryKey(slot.at + shows.length) : mediaEntryKey(slot),
  ),
]

type ScaleOfProps = { jumps: JumpStrip | null; listing: Listing }

/**
 * The index's strip, each mark keyed to the card at its place, or the
 * stand-in there while its page is not read; a mark no entry is under
 * cannot be pressed.
 */
const scaleOf = ({ jumps, listing }: ScaleOfProps): JumpScale | null => {
  if (jumps === null) return null
  const keys = entryKeysOf(listing)
  return stripScaleOf({ strip: jumps, cardAt: (at) => keys[at] ?? null })
}

// A page's query, as `ravenQueries` builds it.
type PagedQuery<Page, Key extends QueryKey> = UseQueryOptions<Page, Error, Page, Key>

// What a page's poll reads of its query: the page as last read.
type PageQueryState<Page> = { state: { data?: Page } }

type UsePagedSlotsProps<Page, Entry, Key extends QueryKey> = {
  // How many entries the paged run holds, once the index says.
  total: number
  // The query for the page that starts at `offset`.
  pageQuery: (offset: number) => PagedQuery<Page, Key>
  // The entries a page holds.
  entriesOf: (page: Page) => readonly Entry[]
  // How soon a page is read again, from what it last held; never unless given.
  poll?: (page: Page | undefined) => number | false
  near: ReadonlySet<number>
  watch: SlotWatch
}

/**
 * A paged run of a listing: a slot for each of its `total` places, each page
 * read once its place nears the screen, the first failure among them, and
 * every entry read at a viewer's asking.
 */
const usePagedSlots = <Page, Entry, Key extends QueryKey>({
  total,
  pageQuery,
  entriesOf,
  poll = () => false,
  near,
  watch,
}: UsePagedSlotsProps<Page, Entry, Key>) => {
  const queryClient = useQueryClient()
  const numbers = listingPagesOf(total)
  const reads = useQueries({
    queries: numbers.map((page) => ({
      ...pageQuery(listingPageOffset(page)),
      enabled: near.has(page),
      refetchInterval: ({ state }: PageQueryState<Page>) => poll(state.data),
    })),
  })
  const pages = new Map(
    reads.flatMap((read, page) => (read.data ? [[page, entriesOf(read.data)] as const] : [])),
  )
  return {
    slots: listingSlotsOf({ total, pages, waiting: (at) => new WaitingSlot({ at, watch }) }),
    pageError: reads.find((read) => read.error !== null)?.error ?? null,
    readAll: async (): Promise<Entry[]> => {
      const read = await Promise.all(
        numbers.map((page) => queryClient.ensureQueryData(pageQuery(listingPageOffset(page)))),
      )
      return read.flatMap(entriesOf)
    },
  }
}

// A listing read a page of files at a time, any library's videos or a TV library's episodes.
const useFilePages = ({
  listing,
  isEnabled,
  canMatch,
  near,
  watch,
}: ReadProps): ListingReadOfFiles => {
  const index = useQuery({ ...mediaIndexQuery(listing), enabled: isEnabled })
  const paged = usePagedSlots({
    total: isEnabled ? (index.data?.total ?? 0) : 0,
    pageQuery: (offset) => mediaPageQuery({ ...listing, offset }),
    entriesOf: (page) => page.items,
    poll: (page) => pollDelay({ canMatch, files: page?.items ?? [] }),
    near,
    watch,
  })
  const listed = index.data && { ...NOTHING_LISTED, files: paged.slots }
  return {
    listing: keptRead({ data: listed, error: index.error }),
    leftover: 0,
    scale: listed ? scaleOf({ jumps: index.data?.jumps ?? null, listing: listed }) : null,
    pageError: paged.pageError,
    readAll: async () => ({ ...NOTHING_LISTED, files: await paged.readAll() }),
    files: readEntries(paged.slots),
  }
}

/**
 * A TV library's shows read a page at a time. The files no show was found
 * for come whole with the index: the Not matched tab lists them, so here
 * they are only counted, and watched while TMDB answers.
 */
const useShowPages = ({
  listing,
  isEnabled,
  canMatch,
  near,
  watch,
}: ReadProps): ListingReadOfFiles => {
  const index = useQuery({
    ...showIndexQuery(listing),
    enabled: isEnabled,
    refetchInterval: ({ state }) =>
      canMatch && anyPending(state.data?.unmatched ?? []) ? POLL_MS : false,
  })
  const paged = usePagedSlots({
    total: isEnabled ? (index.data?.total ?? 0) : 0,
    pageQuery: (offset) => showPageQuery({ ...listing, offset }),
    entriesOf: (page) => page.shows,
    near,
    watch,
  })
  const unmatched = index.data?.unmatched ?? []
  const listed = index.data && { ...NOTHING_LISTED, shows: paged.slots }
  return {
    listing: keptRead({ data: listed, error: index.error }),
    leftover: unmatched.length,
    scale: listed ? scaleOf({ jumps: index.data?.jumps ?? null, listing: listed }) : null,
    pageError: paged.pageError,
    readAll: async () => ({ ...NOTHING_LISTED, shows: await paged.readAll() }),
    files: unmatched,
  }
}

/**
 * A TV library's seasons read a page at a time, in the order their shows
 * list. They have no index: the first page says how many there are, and no
 * strip jumps through them.
 */
const useSeasonPages = ({ listing, isEnabled, near, watch }: ReadProps): ListingReadOfFiles => {
  const first = useQuery({
    ...seasonPageQuery({ ...listing, offset: 0 }),
    enabled: isEnabled,
    // The seasons listed before stand while a new search or order is on its way.
    placeholderData: keepPreviousData,
  })
  const paged = usePagedSlots({
    total: isEnabled ? (first.data?.total ?? 0) : 0,
    pageQuery: (offset) => seasonPageQuery({ ...listing, offset }),
    entriesOf: (page) => page.seasons,
    near,
    watch,
  })
  return {
    listing: keptRead({
      data: first.data && { ...NOTHING_LISTED, seasons: paged.slots },
      error: first.error,
    }),
    leftover: 0,
    scale: null,
    pageError: paged.pageError,
    readAll: async () => ({ ...NOTHING_LISTED, seasons: await paged.readAll() }),
    files: [],
  }
}

// A listing read whole, for a grouped view, whose buckets take in every file.
const useWholeListing = ({
  listing,
  settings,
  isEnabled,
  canMatch,
}: ReadProps): ListingReadOfFiles => {
  const whole = useQuery({
    ...mediaListQuery(listing),
    enabled: isEnabled,
    refetchInterval: ({ state }) => pollDelay({ canMatch, files: state.data ?? [] }),
  })
  const files = whole.data ?? []
  const listed = whole.data && { ...NOTHING_LISTED, files }
  return {
    listing: keptRead({ data: listed, error: whole.error }),
    leftover: 0,
    scale: listed
      ? jumpScale({ sort: settings.sort, files, source: settings.ratingsSource })
      : null,
    pageError: null,
    readAll: async () => listed ?? NOTHING_LISTED,
    files,
  }
}

type UseLibraryListingProps = {
  libraryId: number
  settings: LibrarySettings
  // What a TV library lists; any other lists its files, as a TV library's episodes are.
  level: ShowLevel
  search: string
  seed: number
  isScanning: boolean
}

/**
 * What a library lists, one shape whatever its type: a TV library's shows,
 * its seasons or its episodes, or every file of any other. Shows and files
 * are read a page at a time, only as their places near the screen, after the
 * index that says how many there are and where the strip's marks fall, and
 * seasons after their first page, which says how many there are; a place not
 * read yet is a waiting slot. While thumbnails are made or files matched each
 * read page keeps filling in; a scan's changes come by the server's event and
 * its end.
 */
export const useLibraryListing = ({
  libraryId,
  settings,
  level: chosen,
  search,
  seed,
  isScanning,
}: UseLibraryListingProps): ListingRead => {
  const level = listsShows(settings.kind) ? chosen : SHOW_LEVELS.episodes
  const kind = readKindOf({ settings, level })
  // Files only leave pending while TMDB answers; without it they wait for good.
  const canMatch = useCanMatch({ isEnabled: matchTypeFor(settings.kind) != null })
  const listing = { libraryId, search, sort: settings.sort, seed }
  const near = useNearPages({ listingKey: JSON.stringify({ kind, ...listing }) })
  const props = { listing, settings, canMatch, near: near.pages, watch: near.watch }

  const reads = {
    [LISTING_READS.shows]: useShowPages({ ...props, isEnabled: kind === LISTING_READS.shows }),
    [LISTING_READS.files]: useFilePages({ ...props, isEnabled: kind === LISTING_READS.files }),
    [LISTING_READS.seasons]: useSeasonPages({
      ...props,
      isEnabled: kind === LISTING_READS.seasons,
    }),
    [LISTING_READS.whole]: useWholeListing({ ...props, isEnabled: kind === LISTING_READS.whole }),
  } as const satisfies Record<ListingReadKind, ListingReadOfFiles>
  const { files, ...read } = reads[kind]

  useMatchingPassDone({ libraryId, files })
  useScanDone({ libraryId, isScanning })

  return read
}
