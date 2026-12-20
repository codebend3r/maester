import {
  AUTH_PARAMS,
  DEFAULT_DEVICE_DOWNLOAD_VARIANT,
  DEVICE_DOWNLOAD_VARIANT_PARAM,
  ITEM_QUERY_PARAMS,
  MATCH_SUBJECT_KINDS,
  type MatchSubject,
  PLAY_HISTORY_PARAMS,
  PLAY_HISTORY_SHOWS,
  RADIO_PARAMS,
  SHELF_ORDER_PARAM,
  UPCOMING_PARAMS,
  UPCOMING_SEARCH_PARAM,
  isDeviceDownloadVariant,
  isMatchItemType,
  isMatchSubject,
  isPlayHistoryShow,
  isRadioSeed,
  isShelfOrder,
  isViewingSession,
  radioSeedText,
  sessionQueryOf,
} from '@/contract'
import {
  isListingPageOptions,
  isMediaListOptions,
  listingPageQuery,
  mediaListQuery,
} from '@/mediaListQuery'
import { isMusicListOptions, musicListQuery } from '@/musicListQuery'
import {
  type Guard,
  type Infer,
  isBoolean,
  isNumber,
  isString,
  nullable,
  object,
  optional,
} from '@/schema'
import { HOME_SEARCH_PARAM } from '@/search'

/**
 * What a route's query string is written from: the guard its input passes, which the call's
 * type is read off, and the writer, which checks the input with it first.
 */
export type QueryEncoder<Q> = {
  readonly guard: Guard<Q>
  readonly encode: (input: unknown) => Record<string, string>
}

type QueryEncoderProps<Q> = {
  guard: Guard<Q>
  encode: (input: Q) => Record<string, string>
}

const queryEncoder = <Q>({ guard, encode }: QueryEncoderProps<Q>): QueryEncoder<Q> => ({
  guard,
  encode: (input) => {
    if (!guard(input)) throw new TypeError('A call was handed a query it cannot write.')
    return encode(input)
  },
})

// What the members list's page size and offset are when a call names none.
const MEMBER_PAGE = { size: 100, offset: 0 } as const

const isHistoryPageQuery = object({
  // The cursor a page before this one answered as `next`; null for the newest page.
  before: nullable(isNumber),
  show: isPlayHistoryShow,
  limit: optional(isNumber),
})

type HistoryPageQuery = Infer<typeof isHistoryPageQuery>

const historyQueryOf = ({ before, show, limit }: HistoryPageQuery): Record<string, string> => ({
  ...(before === null ? {} : { [PLAY_HISTORY_PARAMS.before]: String(before) }),
  ...(show === PLAY_HISTORY_SHOWS.all ? {} : { [PLAY_HISTORY_PARAMS.show]: show }),
  ...(limit === undefined ? {} : { [PLAY_HISTORY_PARAMS.limit]: String(limit) }),
})

const isShelfOrderQuery = object({
  // The order the library shelves come in; the server's newest arrivals when left out.
  order: optional(isShelfOrder),
})

type ShelfOrderQuery = Infer<typeof isShelfOrderQuery>

const shelfOrderQueryOf = (query: ShelfOrderQuery | undefined): Record<string, string> => {
  const order = query?.order ?? null
  return order === null ? {} : { [SHELF_ORDER_PARAM]: order }
}

// A search's words, trimmed, under `param`.
const searchUnder = (param: string) =>
  queryEncoder({ guard: isString, encode: (query) => ({ [param]: query.trim() }) })

// The query a search's subject adds: the file, or the show, it is scored against.
const subjectQuery = (subject: MatchSubject | null): Record<string, string> => {
  if (subject == null) return {}
  switch (subject.kind) {
    case MATCH_SUBJECT_KINDS.media:
      return { mediaId: String(subject.id) }
    case MATCH_SUBJECT_KINDS.item:
      return { itemId: String(subject.id) }
    default: {
      const unreachable: never = subject
      return unreachable
    }
  }
}

/**
 * The query string of every route that takes one, by what it is for. Each route in `ROUTES`
 * names its encoder here, and the API client's calls take the encoder's input.
 */
export const ROUTE_QUERIES = {
  memberPage: queryEncoder({
    guard: optional(object({ pageSize: optional(isNumber), pageOffset: optional(isNumber) })),
    encode: (page) => ({
      [AUTH_PARAMS.pageSize]: String(page?.pageSize ?? MEMBER_PAGE.size),
      [AUTH_PARAMS.pageOffset]: String(page?.pageOffset ?? MEMBER_PAGE.offset),
    }),
  }),
  mediaList: queryEncoder({ guard: isMediaListOptions, encode: mediaListQuery.params }),
  listingPage: queryEncoder({ guard: isListingPageOptions, encode: listingPageQuery.params }),
  musicList: queryEncoder({ guard: isMusicListOptions, encode: musicListQuery.params }),
  // A library's played videos: at most `limit`, those that count as watched alone with `watchedOnly`.
  libraryHistory: queryEncoder({
    guard: object({ limit: isNumber, watchedOnly: optional(isBoolean) }),
    encode: ({ limit, watchedOnly = false }) => ({
      limit: String(limit),
      ...(watchedOnly ? { watched: 'true' } : {}),
    }),
  }),
  // The server's folders under `path`, its roots without one.
  browse: queryEncoder({
    guard: optional(isString),
    encode: (path): Record<string, string> => (path ? { path } : {}),
  }),
  nextInSession: queryEncoder({
    guard: object({ session: isViewingSession }),
    encode: ({ session }) => sessionQueryOf(session),
  }),
  deviceDownload: queryEncoder({
    // Which copy to ask for; nothing for the default, so a server from before `sdr` reads it the same.
    guard: object({ variant: optional(isDeviceDownloadVariant) }),
    encode: ({ variant = DEFAULT_DEVICE_DOWNLOAD_VARIANT }): Record<string, string> =>
      variant === DEFAULT_DEVICE_DOWNLOAD_VARIANT
        ? {}
        : { [DEVICE_DOWNLOAD_VARIANT_PARAM]: variant },
  }),
  nextEpisode: queryEncoder({
    // The library a show's page was opened from, whose files alone its Play picks from; every library's without one.
    guard: object({ libraryId: optional(nullable(isNumber)) }),
    encode: ({ libraryId }): Record<string, string> =>
      libraryId == null ? {} : { [ITEM_QUERY_PARAMS.library]: String(libraryId) },
  }),
  itemImages: queryEncoder({
    // The library whose cards' pictures are being chosen, and a file on the split card whose poster is.
    guard: object({ libraryId: isNumber, file: optional(isNumber) }),
    encode: ({ libraryId, file }): Record<string, string> => ({
      [ITEM_QUERY_PARAMS.library]: String(libraryId),
      ...(file == null ? {} : { [ITEM_QUERY_PARAMS.file]: String(file) }),
    }),
  }),
  homeShelves: queryEncoder({
    guard: optional(isShelfOrderQuery),
    encode: shelfOrderQueryOf,
  }),
  homeRow: queryEncoder({ guard: isShelfOrderQuery, encode: shelfOrderQueryOf }),
  homeSearch: searchUnder(HOME_SEARCH_PARAM),
  upcomingSearch: searchUnder(UPCOMING_SEARCH_PARAM),
  upcomingShelf: queryEncoder({
    // The cursor the page before answered as `next`; null for the first page.
    guard: object({ after: nullable(isString) }),
    encode: ({ after }): Record<string, string> =>
      after === null ? {} : { [UPCOMING_PARAMS.after]: after },
  }),
  ownHistory: queryEncoder({ guard: isHistoryPageQuery, encode: historyQueryOf }),
  everyonesHistory: queryEncoder({
    // One account's history; null for everyone's.
    guard: object({ ...isHistoryPageQuery.shape, accountId: nullable(isString) }),
    encode: ({ accountId, ...query }) => ({
      ...historyQueryOf(query),
      ...(accountId === null ? {} : { [PLAY_HISTORY_PARAMS.account]: accountId }),
    }),
  }),
  /**
   * TMDB's results for Fix match, scored against what `subject` has on disk; `libraryId`'s
   * type comes first among equals.
   */
  matchSearch: queryEncoder({
    guard: object({
      type: isMatchItemType,
      query: isString,
      year: optional(nullable(isNumber)),
      libraryId: optional(nullable(isNumber)),
      subject: optional(nullable(isMatchSubject)),
    }),
    encode: ({ type, query, year, libraryId, subject = null }) => ({
      type,
      query: query.trim(),
      ...(year == null ? {} : { year: String(year) }),
      ...(libraryId == null ? {} : { libraryId: String(libraryId) }),
      ...subjectQuery(subject),
    }),
  }),
  // What to search MusicBrainz for; the album's own title and artist when left out.
  albumMatchSearch: queryEncoder({
    guard: object({ query: optional(isString) }),
    encode: ({ query }): Record<string, string> => (query === undefined ? {} : { query }),
  }),
  radio: queryEncoder({
    guard: object({ seed: isRadioSeed }),
    encode: ({ seed }) => ({ [RADIO_PARAMS.seed]: radioSeedText(seed) }),
  }),
} as const
