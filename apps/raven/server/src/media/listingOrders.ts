import { Inject, Injectable } from '@nestjs/common'
import { MEDIA_SORTS, type MediaListParams, type MediaSort } from '@raven/core'
import { CatalogMemo } from '@/db/catalogMemo'
import { DatabaseService } from '@/db/database'
import {
  ORDER_BY,
  SHOW_FILES,
  SHOW_ORDER_BY,
  SHOW_SORT_COLUMNS,
  SHOW_VIEWING,
  mediaListingSql,
  showListingSql,
} from '@/media/mediaRows'
import { shuffle } from '@/media/shuffle'
import { foldForSearch, holdsWords, searchWordsOf } from '@/search/searchWords'

// How many listings' orders are remembered: a few libraries, each in the sorts people really pick.
const ORDERS_KEPT = 48

// How many libraries' titles are remembered folded, ready to search.
const TEXTS_KEPT = 24

// A library in one of its sorts.
type Order = { libraryId: number; sort: MediaSort }

// A library's listing as a client asks for it; `seed` deals a random one, whose count needs none.
export type ListingAsked = Order &
  Pick<MediaListParams, 'search'> &
  Partial<Pick<MediaListParams, 'seed'>>

type IdRow = { id: number }

type TextRow = {
  id: number
  title: string
  item_title: string | null
  item_original_title: string | null
}

type ShowOrderRow = {
  id: number
  title: string
  original_title: string | null
  year: number | null
  released: string | null
  added_at: string
  latest_aired: string | null
  bitrate: number | null
  score: number | null
}

// A show in its library's order: what the jump strip reads of it, and its titles folded for a search.
export type OrderedShow = Omit<ShowOrderRow, 'original_title'> & { text: string }

const textOf = (titles: readonly (string | null)[]): string =>
  foldForSearch(titles.map((title) => title ?? '').join(' '))

type DealtProps<T> = { entries: readonly T[]; asked: ListingAsked }

// The entries in their own order, or for a random one dealt by its seed, as every page deals them.
const dealt = <T>({ entries, asked: { sort, seed = 0 } }: DealtProps<T>): readonly T[] =>
  sort === MEDIA_SORTS.random ? shuffle({ items: entries, seed }) : entries

/**
 * The order each library lists its videos and shows in, read whole once and remembered until the
 * libraries change. It is the same for every account, and reading it is what a listing costs: a
 * page, a count, a search and the jump strip all read every file of the library for it. The cards
 * themselves, which wear what an account watched, are read by id, a page at a time.
 */
@Injectable()
export class ListingOrders {
  private readonly mediaOrders: CatalogMemo<readonly number[]>
  private readonly mediaTexts: CatalogMemo<ReadonlyMap<number, string>>
  private readonly showOrders: CatalogMemo<readonly OrderedShow[]>

  constructor(@Inject(DatabaseService) private readonly database: DatabaseService) {
    const { catalog } = database
    this.mediaOrders = new CatalogMemo({ catalog, maxEntries: ORDERS_KEPT })
    this.mediaTexts = new CatalogMemo({ catalog, maxEntries: TEXTS_KEPT })
    this.showOrders = new CatalogMemo({ catalog, maxEntries: ORDERS_KEPT })
  }

  // The ids of a library's videos as `/media` lists them, a movie of several files once.
  mediaIds(asked: ListingAsked): readonly number[] {
    const { libraryId, search } = asked
    const ids = this.mediaOrder(asked)
    const words = searchWordsOf(search)
    if (words.length === 0) return dealt({ entries: ids, asked })
    const texts = this.textsOf(libraryId)
    const found = ids.filter((id) => holdsWords({ text: texts.get(id) ?? '', words }))
    return dealt({ entries: found, asked })
  }

  // A library's shows as `/shows` lists them.
  shows(asked: ListingAsked): readonly OrderedShow[] {
    const shows = this.showOrder(asked)
    const words = searchWordsOf(asked.search)
    const found =
      words.length === 0 ? shows : shows.filter(({ text }) => holdsWords({ text, words }))
    return dealt({ entries: found, asked })
  }

  private mediaOrder({ libraryId, sort }: Order): readonly number[] {
    return this.mediaOrders.of({
      key: `${libraryId}.${sort}`,
      read: () =>
        this.database.db
          .prepare<[number], IdRow>(
            mediaListingSql({ columns: 'id', tail: `ORDER BY ${ORDER_BY[sort]}` }),
          )
          .all(libraryId)
          .map(({ id }) => id),
    })
  }

  // What a search of a library's videos looks through: the file's title and its movie's.
  private textsOf(libraryId: number): ReadonlyMap<number, string> {
    return this.mediaTexts.of({
      key: String(libraryId),
      read: () =>
        new Map(
          this.database.db
            .prepare<[number], TextRow>(
              mediaListingSql({
                columns: 'id, title, item_title, item_original_title',
                tail: '',
              }),
            )
            .all(libraryId)
            .map((row) => [row.id, textOf([row.title, row.item_title, row.item_original_title])]),
        ),
    })
  }

  private showOrder({ libraryId, sort }: Order): readonly OrderedShow[] {
    return this.showOrders.of({
      key: `${libraryId}.${sort}`,
      read: () =>
        this.database.db
          .prepare<[number], ShowOrderRow>(
            showListingSql({
              files: SHOW_FILES.library,
              viewing: SHOW_VIEWING.none,
              columns: `sh.id, sh.title, sh.original_title, sh.year, sh.released, ${SHOW_SORT_COLUMNS}`,
              tail: `GROUP BY sh.id ORDER BY ${SHOW_ORDER_BY[sort]}`,
            }),
          )
          .all(libraryId)
          .map(({ original_title, ...show }) => ({
            ...show,
            text: textOf([show.title, original_title]),
          })),
    })
  }
}
