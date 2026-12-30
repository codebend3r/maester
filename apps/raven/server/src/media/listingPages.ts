import { Inject, Injectable } from '@nestjs/common'
import {
  type JumpStrip,
  type ListingIndex,
  type ListingPageParams,
  MEDIA_SORTS,
  type MediaPage,
  type MediaSort,
  type RatingSource,
  type SeasonPage,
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
import { CatalogMemo } from '@/db/catalogMemo'
import { DatabaseService } from '@/db/database'
import { byIds } from '@/media/byIds'
import { type FilteredListing, ListingFilterer } from '@/media/listingFilterer'
import { ListingOrders, type OrderedShow } from '@/media/listingOrders'
import { mediaListingSql } from '@/media/mediaRows'
import { MediaRepository } from '@/media/mediaRepository'
import { SeasonListings } from '@/media/seasonListings'

// A page of a listing: its search, sort and deal, and where in it the page starts and how many it holds.
type PageOf = FilteredListing & Pick<ListingPageParams, 'offset' | 'limit'>

/**
 * A listing's index: what its search and sort hold, and the library's source its scores are read
 * from. A random order's is the same for every deal, so none is named.
 */
type IndexOf = Omit<FilteredListing, 'seed'> & { source: RatingSource }

// How many jump strips are remembered.
const INDEXES_KEPT = 48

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
  item_released: string | null
  score: number | null
}

const MEDIA_SORT_COLUMNS =
  'id, title, year, bitrate, size, width, height, added_at, changed_at, item_title, item_year, item_released, score'

const isRandom = (sort: MediaSort): boolean => sort === MEDIA_SORTS.random

type StripOfProps = Parameters<typeof jumpScaleOf>[0]

// The jump strip over a listing's entries in their order, each mark with where its first entry is.
const stripOf = (listing: StripOfProps): JumpStrip | null => {
  const scale = jumpScaleOf(listing)
  return scale && jumpStripOf({ scale, order: listing.entries.map((entry) => entry.key) })
}

type PageSliceProps<T> = { entries: readonly T[]; page: Pick<PageOf, 'offset' | 'limit'> }

const pageSlice = <T>({ entries, page: { offset, limit } }: PageSliceProps<T>): T[] =>
  entries.slice(offset, offset + limit)

const showEntryOf = (show: OrderedShow) =>
  showJumpEntry({
    key: showEntryKey(show),
    title: show.title,
    year: show.year,
    released: show.released,
    latestAired: show.latest_aired,
    bitrate: show.bitrate === null ? null : Math.round(show.bitrate),
    addedAt: show.added_at,
    score: show.score,
  })

/**
 * A library's listing read a page at a time, and what a client needs of the
 * whole of it without reading it: how many entries it holds and where each
 * mark of its jump strip starts. Every read keeps `/media`'s and `/shows`'
 * order, search and deal (`ListingOrders`), so the pages laid end to end are
 * the listing.
 */
@Injectable()
export class ListingPages {
  private readonly mediaIndexes: CatalogMemo<ListingIndex>

  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(MediaRepository) private readonly media: MediaRepository,
    @Inject(ListingOrders) private readonly orders: ListingOrders,
    @Inject(SeasonListings) private readonly seasons: SeasonListings,
    @Inject(ListingFilterer) private readonly filterer: ListingFilterer,
  ) {
    this.mediaIndexes = new CatalogMemo({ catalog: database.catalog, maxEntries: INDEXES_KEPT })
  }

  // A page of a library's videos, with how many the whole listing holds.
  mediaPage(page: PageOf): MediaPage {
    const { account } = page
    const ids = this.filterer.mediaIds(page)
    return {
      total: ids.length,
      items: this.media.getMany({ ids: pageSlice({ entries: ids, page }), account }),
    }
  }

  /**
   * How many videos a library's listing holds and its jump strip, read from
   * the columns its sorts go by alone; a random order has no strip, and is
   * only counted. A filtered one is never remembered: the watched filter
   * goes by the account.
   */
  mediaIndex({ source, ...listing }: IndexOf): ListingIndex {
    const { libraryId, search, sort, filters } = listing
    if (isRandom(sort)) return { total: this.filterer.mediaIds(listing).length, jumps: null }
    const read = () => this.readMediaIndex({ source, ...listing })
    if (search !== '' || filters !== undefined) return read()
    return this.mediaIndexes.of({ key: `${libraryId}.${sort}.${source}`, read })
  }

  private readMediaIndex({ source, ...listing }: IndexOf): ListingIndex {
    const { libraryId, sort } = listing
    const rows = byIds({
      ids: this.filterer.mediaIds(listing),
      entries: this.database.db
        .prepare<[number], MediaSortRow>(mediaListingSql({ columns: MEDIA_SORT_COLUMNS, tail: '' }))
        .all(libraryId),
      idOf: ({ id }) => id,
    })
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
            : {
                title: row.item_title,
                year: row.item_year,
                released: row.item_released,
                score: row.score,
              },
      }),
    )
    return { total: rows.length, jumps: stripOf({ sort, entries, hasShows: false, source }) }
  }

  // How many shows a TV library holds, as its All tab lists them unsearched.
  countShows(libraryId: number): number {
    return this.orders.shows({ libraryId, search: '', sort: MEDIA_SORTS.title }).length
  }

  // A page of a library's shows, with how many the whole listing holds.
  showPage(page: PageOf): ShowPage {
    const { libraryId, account } = page
    const listed = this.filterer.shows(page)
    const showIds = pageSlice({ entries: listed, page }).map(({ id }) => id)
    return {
      total: listed.length,
      shows: this.media.showsInOrder({ libraryId, showIds, account }),
    }
  }

  /**
   * A page of a TV library's seasons: its shows in the listing's order and
   * search, each one's seasons by number with its specials last, and of each
   * how many episodes are on disk and the one Play starts.
   */
  seasonPage(page: PageOf): SeasonPage {
    const { libraryId, account } = page
    const onDisk = this.seasons.byShow(libraryId)
    const listed = this.filterer.shows(page).flatMap(({ id }) => onDisk.get(id) ?? [])
    const seasons = pageSlice({ entries: listed, page })
    return {
      total: listed.length,
      seasons: this.seasons.entries({ libraryId, seasons, account }),
    }
  }

  /**
   * A TV library's index: how many shows its listing holds, the files no
   * show was found for (listed after the shows, as `/shows` lists them), and
   * the jump strip over both, each mark's place counted through the shows,
   * then those files.
   */
  showIndex({ source, ...listing }: IndexOf): ShowListingIndex {
    const { sort } = listing
    const unmatched = this.filterer.unmatched(listing)
    const shows = this.filterer.shows(listing)
    if (isRandom(sort)) return { total: shows.length, jumps: null, unmatched }
    const entries = [
      ...shows.map(showEntryOf),
      ...unmatched.map((media) => mediaItemJumpEntry({ media, source })),
    ]
    return {
      total: shows.length,
      jumps: stripOf({ sort, entries, hasShows: shows.length > 0, source }),
      unmatched,
    }
  }
}
