import { Inject, Injectable } from '@nestjs/common'
import {
  type JumpStrip,
  type ListingIndex,
  type ListingPageParams,
  MEDIA_SORTS,
  type MediaListParams,
  type MediaPage,
  type MediaSort,
  type RatingSource,
  type ShowListingIndex,
  type ShowPage,
  jumpScaleOf,
  jumpStripOf,
  mediaEntryKey,
  mediaItemJumpEntry,
  mediaJumpEntry,
  showEntryKey,
  showJumpEntry,
} from '@raven/core'
import { DatabaseService } from '@/db/database'
import {
  MEDIA_SEARCHED,
  ORDER_BY,
  SHOWS_SEARCHED,
  SHOW_ORDER_BY,
  SHOW_SORT_COLUMNS,
  mediaListingSql,
  showListingSql,
} from '@/media/mediaRows'
import { MediaRepository } from '@/media/mediaRepository'
import { shuffle } from '@/media/shuffle'
import type { AccountKey, ByAccount } from '@/media/viewingAccountKeys'
import { type SearchWordParams, wordsSearchOf } from '@/search/searchWords'

// A listing's search and sort, the library it lists, and whose viewing it reads.
type ListingOf = Pick<MediaListParams, 'search' | 'sort'> & {
  libraryId: number
  account: AccountKey
}

// A page of a listing: its search, sort and deal, and where in it the page starts and how many it holds.
type PageOf = ListingOf & Pick<ListingPageParams, 'seed' | 'offset' | 'limit'>

// A library to count the shows of, for one account.
type CountShowsOf = Pick<ListingOf, 'libraryId' | 'account'>

// What a show count reads of a listing: its library, its search and whose viewing.
type ShowCountOf = CountShowsOf & Pick<ListingOf, 'search'>

// A listing's index: what its search and sort hold, and the library's source its scores are read from.
type IndexOf = ListingOf & { source: RatingSource }

type IdRow = { id: number }

type CountRow = { count: number }

// What the jump strip reads of a video in the listing's order.
type MediaSortRow = {
  id: number
  title: string
  year: number | null
  bitrate: number | null
  size: number
  width: number | null
  height: number | null
  added_at: string
  changed_at: string
  item_title: string | null
  item_year: number | null
  score: number | null
}

// What the jump strip reads of a show in the listing's order.
type ShowSortRow = {
  id: number
  title: string
  year: number | null
  added_at: string
  latest_aired: string | null
  bitrate: number | null
  score: number | null
}

const MEDIA_SORT_COLUMNS =
  'id, title, year, bitrate, size, width, height, added_at, changed_at, item_title, item_year, score'

const SHOW_INDEX_COLUMNS = `sh.id, sh.title, sh.year, ${SHOW_SORT_COLUMNS}`

const isRandom = (sort: MediaSort): boolean => sort === MEDIA_SORTS.random

// SQLite reads a negative LIMIT as none.
const NO_LIMIT = -1

// A slice of the listing the SQL is asked for: how many rows, from where.
type Window = { limit: number; offset: number }

type PageIdsProps = Pick<PageOf, 'sort' | 'seed' | 'offset' | 'limit'> & {
  // The listing's ids in its order, `limit` of them from `offset`.
  read: (window: Window) => number[]
}

/**
 * The ids of a page, in the listing's order: sliced in SQL, or for a random
 * order every id read and dealt with its seed, as the whole listing deals
 * them, then its slice cut.
 */
const pageIds = ({ sort, seed, offset, limit, read }: PageIdsProps): number[] => {
  if (!isRandom(sort)) return read({ limit, offset })
  return shuffle({ items: read({ limit: NO_LIMIT, offset: 0 }), seed }).slice(
    offset,
    offset + limit,
  )
}

type StripOfProps = Parameters<typeof jumpScaleOf>[0]

// The jump strip over a listing's entries in their order, each mark with where its first entry is.
const stripOf = (listing: StripOfProps): JumpStrip | null => {
  const scale = jumpScaleOf(listing)
  return scale && jumpStripOf({ scale, order: listing.entries.map((entry) => entry.key) })
}

type ByIdsProps<T> = { ids: readonly number[]; entries: readonly T[]; idOf: (entry: T) => number }

// `entries` in the order of `ids`; an id with no entry is left out.
const byIds = <T>({ ids, entries, idOf }: ByIdsProps<T>): T[] => {
  const found = new Map(entries.map((entry) => [idOf(entry), entry]))
  return ids.flatMap((id) => found.get(id) ?? [])
}

/**
 * A library's listing read a page at a time, and what a client needs of the
 * whole of it without reading it: how many entries it holds and where each
 * mark of its jump strip starts. Every read keeps `/media`'s and `/shows`'
 * order, search and deal, so the pages laid end to end are the listing.
 * A page is sliced in SQL; a random order deals from every id, as the whole
 * listing does, then cuts its slice.
 */
@Injectable()
export class ListingPages {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(MediaRepository) private readonly media: MediaRepository,
  ) {}

  private get db() {
    return this.database.db
  }

  // The ids of a page of a library's videos, in the listing's order.
  private mediaIds({ libraryId, search, account, ...page }: PageOf): number[] {
    const words = wordsSearchOf(search)
    const statement = this.db.prepare<
      [ByAccount & SearchWordParams, number, number, number],
      IdRow
    >(
      mediaListingSql({
        columns: 'id',
        matching: words.matching(MEDIA_SEARCHED),
        tail: `ORDER BY ${ORDER_BY[page.sort]} LIMIT ? OFFSET ?`,
      }),
    )
    return pageIds({
      ...page,
      read: ({ limit, offset }) =>
        statement.all({ account, ...words.params }, libraryId, limit, offset).map((row) => row.id),
    })
  }

  // How many videos a library's searched listing holds, counted without reading them.
  private mediaCount({ libraryId, search, account }: ListingOf): number {
    const words = wordsSearchOf(search)
    return (
      this.db
        .prepare<[ByAccount & SearchWordParams, number], CountRow>(
          mediaListingSql({
            columns: 'COUNT(*) AS count',
            matching: words.matching(MEDIA_SEARCHED),
            tail: '',
          }),
        )
        .get({ account, ...words.params }, libraryId)?.count ?? 0
    )
  }

  // A page of a library's videos, with how many the whole listing holds.
  mediaPage(page: PageOf): MediaPage {
    return {
      total: this.mediaCount(page),
      items: this.media.getMany({ ids: this.mediaIds(page), account: page.account }),
    }
  }

  /**
   * How many videos a library's listing holds and its jump strip, read from
   * the columns its sorts go by alone; a random order has no strip, and is
   * only counted.
   */
  mediaIndex({ source, ...listing }: IndexOf): ListingIndex {
    const { libraryId, search, sort, account } = listing
    if (isRandom(sort)) return { total: this.mediaCount(listing), jumps: null }
    const words = wordsSearchOf(search)
    const rows = this.db
      .prepare<[ByAccount & SearchWordParams, number], MediaSortRow>(
        mediaListingSql({
          columns: MEDIA_SORT_COLUMNS,
          matching: words.matching(MEDIA_SEARCHED),
          tail: `ORDER BY ${ORDER_BY[sort]}`,
        }),
      )
      .all({ account, ...words.params }, libraryId)
    const entries = rows.map((row) =>
      mediaJumpEntry({
        key: mediaEntryKey(row),
        title: row.title,
        year: row.year,
        bitrate: row.bitrate,
        size: row.size,
        width: row.width,
        height: row.height,
        addedAt: row.added_at,
        changedAt: row.changed_at,
        item:
          row.item_title === null
            ? null
            : { title: row.item_title, year: row.item_year, score: row.score },
      }),
    )
    return { total: rows.length, jumps: stripOf({ sort, entries, hasShows: false, source }) }
  }

  // The ids of a page of a library's shows, in the listing's order.
  private showIds({ libraryId, search, account, ...page }: PageOf): number[] {
    const words = wordsSearchOf(search)
    const statement = this.db.prepare<
      [ByAccount & SearchWordParams, number, null, null, number, number],
      IdRow
    >(
      showListingSql({
        // The sorts order by the columns a show is summed into, so the ids are read beside them.
        columns: `sh.id, ${SHOW_SORT_COLUMNS}`,
        matching: words.matching(SHOWS_SEARCHED),
        tail: `GROUP BY sh.id ORDER BY ${SHOW_ORDER_BY[page.sort]} LIMIT ? OFFSET ?`,
      }),
    )
    return pageIds({
      ...page,
      read: ({ limit, offset }) =>
        statement
          .all({ account, ...words.params }, libraryId, null, null, limit, offset)
          .map((row) => row.id),
    })
  }

  // How many shows a library's searched listing holds, counted without reading them.
  private showCount({ libraryId, search, account }: ShowCountOf): number {
    const words = wordsSearchOf(search)
    return (
      this.db
        .prepare<[ByAccount & SearchWordParams, number, null, null], CountRow>(
          showListingSql({
            columns: 'COUNT(DISTINCT sh.id) AS count',
            matching: words.matching(SHOWS_SEARCHED),
            tail: '',
          }),
        )
        .get({ account, ...words.params }, libraryId, null, null)?.count ?? 0
    )
  }

  // How many shows a TV library holds, as its All tab lists them unsearched.
  countShows({ libraryId, account }: CountShowsOf): number {
    return this.showCount({ libraryId, search: '', account })
  }

  // A page of a library's shows, with how many the whole listing holds.
  showPage(page: PageOf): ShowPage {
    const { libraryId, account } = page
    const ids = this.showIds(page)
    const shows = ids.length === 0 ? [] : this.media.listShows({ libraryId, showIds: ids, account })
    return {
      total: this.showCount(page),
      shows: byIds({ ids, entries: shows, idOf: (entry) => entry.show.id }),
    }
  }

  /**
   * A TV library's index: how many shows its listing holds, the files no
   * show was found for (listed after the shows, as `/shows` lists them), and
   * the jump strip over both, each mark's place counted through the shows,
   * then those files.
   */
  showIndex({ source, ...listing }: IndexOf): ShowListingIndex {
    const { libraryId, search, sort, account } = listing
    const unmatched = this.media.listUnmatched({ libraryId, search, account })
    if (isRandom(sort)) return { total: this.showCount(listing), jumps: null, unmatched }
    const words = wordsSearchOf(search)
    const rows = this.db
      .prepare<[ByAccount & SearchWordParams, number, null, null], ShowSortRow>(
        showListingSql({
          columns: SHOW_INDEX_COLUMNS,
          matching: words.matching(SHOWS_SEARCHED),
          tail: `GROUP BY sh.id ORDER BY ${SHOW_ORDER_BY[sort]}`,
        }),
      )
      .all({ account, ...words.params }, libraryId, null, null)
    const entries = [
      ...rows.map((row) =>
        showJumpEntry({
          key: showEntryKey(row),
          title: row.title,
          year: row.year,
          latestAired: row.latest_aired,
          bitrate: row.bitrate === null ? null : Math.round(row.bitrate),
          addedAt: row.added_at,
          score: row.score,
        }),
      ),
      ...unmatched.map((media) => mediaItemJumpEntry({ media, source })),
    ]
    return {
      total: rows.length,
      jumps: stripOf({ sort, entries, hasShows: rows.length > 0, source }),
      unmatched,
    }
  }
}
