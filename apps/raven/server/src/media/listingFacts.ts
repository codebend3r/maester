import { Inject, Injectable } from '@nestjs/common'
import {
  type ListingFacts,
  SCORE_FLOORS,
  WATCHED_FILTERS,
  isStringArray,
  releaseDayOf,
  resolutionLabel,
} from '@raven/core'
import { CatalogMemo } from '@/db/catalogMemo'
import { DatabaseService } from '@/db/database'
import { parseJsonAs } from '@/db/json'
import { groupBy } from '@/groupBy'
import {
  SHOW_FILES,
  SHOW_SORT_COLUMNS,
  SHOW_VIEWING,
  mediaListingSql,
  showListingSql,
} from '@/media/mediaRows'
import { FIRST_ITEM, fileWatched } from '@/media/mediaSql'
import type { AccountKey } from '@/media/viewingAccountKeys'
import { ItemStudios } from '@/studios/itemStudios'
import { studiosOf } from '@/studios/studioIdentity'

// How many libraries' facts are remembered.
const FACTS_KEPT = 24

// What a library's title is filtered by that is the same for every account.
type CatalogFacts = Omit<ListingFacts, 'watched'>

// A title's facts, and the card its viewing counts for: a show's own, or the one its files share.
type CatalogTitle = { facts: CatalogFacts; card: string }

// Every title of a library, by the id its listing knows it by, and what each studio among them is called.
type LibraryFacts = {
  titles: ReadonlyMap<number, CatalogTitle>
  studioNames: StudioNames
}

type StudioNames = ReadonlyMap<string, string>

// A library's facts with one account's viewing among them.
type AccountFacts = Pick<LibraryFacts, 'studioNames'> & {
  titles: ReadonlyMap<number, ListingFacts>
}

type Title = {
  id: number
  card: string
  // The movie or show whose genres and studios it goes by; null for a file matched to none.
  itemId: number | null
  released: string | null
  score: number | null
  resolutions: readonly string[]
}

type FrameRow = { width: number | null; height: number | null }

type FileRow = FrameRow & {
  id: number
  item_released: string | null
  item_year: number | null
  year: number | null
  score: number | null
}

type ShowRow = { id: number; released: string | null; year: number | null; score: number | null }

type ShowFrameRow = FrameRow & { show_id: number }

type TitleItemRow = {
  media_id: number
  // Its first item, and the movie or show that one belongs to.
  item_id: number
  title_id: number
  split: string | null
}

type GenresRow = { id: number; genres: string }

type FileViewingRow = {
  id: number
  item_id: number | null
  split: string | null
  watched: number
  is_started: number
}

type ShowViewingRow = { id: number; episodes: number; watched: number; is_started: number }

type ByAccount = { account: AccountKey }

// Whose listing the facts are of: a TV library's shows, or any other's videos.
type LibraryAsked = { libraryId: number; isShows: boolean }

type ViewedLibrary = LibraryAsked & ByAccount

type ViewedCardsProps = Omit<ViewedLibrary, 'isShows'>

// The cards an account has finished, and those it is part way through.
type ViewedCards = { finished: ReadonlySet<string>; started: ReadonlySet<string> }

type ViewingOfProps = ViewedCards & { card: string }

// How far the account got through a card; a film watched again is both finished and in progress.
const viewingOf = ({ card, finished, started }: ViewingOfProps): readonly string[] => {
  const seen = [
    ...(started.has(card) ? [WATCHED_FILTERS.inProgress] : []),
    ...(finished.has(card) ? [WATCHED_FILTERS.finished] : []),
  ]
  return seen.length === 0 ? [WATCHED_FILTERS.unwatched] : seen
}

type CardKeyOfProps = { id: number; itemId: number | null; split: string | null }

/**
 * What the files of one card share: their item and, for a movie split onto several cards, the
 * split. One watched is the whole card watched, as `cardWatched` has it.
 */
const cardKeyOf = ({ id, itemId, split }: CardKeyOfProps): string =>
  itemId === null ? `file.${id}` : `item.${itemId}.${split ?? ''}`

const showCardOf = (id: number): string => `show.${id}`

// The decade of a day or a year, by its first year: 1990 for `1994-10-14`.
const decadesOf = (released: string | null): readonly string[] => {
  const year = Number.parseInt(released ?? '', 10)
  return Number.isNaN(year) ? [] : [String(Math.floor(year / 10) * 10)]
}

const resolutionsOf = (frames: readonly FrameRow[]): readonly string[] => [
  ...new Set(frames.flatMap((frame) => resolutionLabel(frame) ?? [])),
]

// Every score it is held to and passes, so one of 8.3 is among those of 8 and up and of 7 and up.
const scoresOf = (score: number | null): readonly string[] =>
  score === null ? [] : SCORE_FLOORS.filter((floor) => score >= floor).map(String)

/**
 * What each title of a library is filtered by. What the libraries hold is read whole once and
 * remembered until they change; how far an account got through each title is read every time,
 * since it is that account's alone.
 */
@Injectable()
export class ListingFactsReader {
  private readonly kept: CatalogMemo<LibraryFacts>

  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(ItemStudios) private readonly studios: ItemStudios,
  ) {
    this.kept = new CatalogMemo({ catalog: database.catalog, maxEntries: FACTS_KEPT })
  }

  // A library's facts for `account`, by the ids its listing lists.
  read({ account, ...asked }: ViewedLibrary): AccountFacts {
    const { titles, studioNames } = this.kept.of({
      key: `${asked.libraryId}.${asked.isShows}`,
      read: () => this.readCatalog(asked),
    })
    const viewed = asked.isShows
      ? this.viewedShows({ account, ...asked })
      : this.viewedFiles({ account, ...asked })
    return {
      studioNames,
      titles: new Map(
        [...titles].map(([id, { facts, card }]) => [
          id,
          { ...facts, watched: viewingOf({ card, ...viewed }) },
        ]),
      ),
    }
  }

  private readCatalog({ libraryId, isShows }: LibraryAsked): LibraryFacts {
    const titles = isShows ? this.shows(libraryId) : this.files(libraryId)
    const itemIds = [...new Set(titles.flatMap(({ itemId }) => itemId ?? []))]
    const genres = this.genres(itemIds)
    const names = this.studios.names(itemIds)
    const studios = new Map(itemIds.map((id) => [id, studiosOf(names.get(id) ?? [])]))
    return {
      studioNames: new Map(
        [...studios.values()].flat().map(({ key, name }): [string, string] => [key, name]),
      ),
      titles: new Map(
        titles.map(({ id, card, itemId, released, score, resolutions }) => [
          id,
          {
            card,
            facts: {
              genre: (itemId === null ? null : genres.get(itemId)) ?? [],
              decade: decadesOf(released),
              resolution: resolutions,
              score: scoresOf(score),
              studio: ((itemId === null ? null : studios.get(itemId)) ?? []).map(({ key }) => key),
            },
          },
        ]),
      ),
    }
  }

  private files(libraryId: number): Title[] {
    const items = this.titleItems(libraryId)
    return this.database.db
      .prepare<[number], FileRow>(
        mediaListingSql({
          columns: 'id, width, height, item_released, item_year, year, score',
          tail: '',
        }),
      )
      .all(libraryId)
      .map((row) => {
        const item = items.get(row.id) ?? null
        return {
          id: row.id,
          card: cardKeyOf({
            id: row.id,
            itemId: item?.item_id ?? null,
            split: item?.split ?? null,
          }),
          itemId: item?.title_id ?? null,
          released: releaseDayOf({ released: row.item_released, year: row.item_year ?? row.year }),
          score: row.score,
          resolutions: resolutionsOf([row]),
        }
      })
  }

  private shows(libraryId: number): Title[] {
    const listed = { files: SHOW_FILES.library, viewing: SHOW_VIEWING.none }
    const frames = groupBy({
      items: this.database.db
        .prepare<[number], ShowFrameRow>(
          showListingSql({
            ...listed,
            columns: 'DISTINCT f.show_id, f.width, f.height',
            tail: '',
          }),
        )
        .all(libraryId),
      key: ({ show_id }) => show_id,
    })
    return this.database.db
      .prepare<[number], ShowRow>(
        showListingSql({
          ...listed,
          columns: `sh.id, sh.released, sh.year, ${SHOW_SORT_COLUMNS}`,
          tail: 'GROUP BY sh.id',
        }),
      )
      .all(libraryId)
      .map((row) => ({
        id: row.id,
        card: showCardOf(row.id),
        itemId: row.id,
        released: releaseDayOf(row),
        score: row.score,
        resolutions: resolutionsOf(frames.get(row.id) ?? []),
      }))
  }

  // The movie or show each file of a library is of, an episode's its show; a file matched to none is left out.
  private titleItems(libraryId: number): ReadonlyMap<number, TitleItemRow> {
    return new Map(
      this.database.db
        .prepare<[number], TitleItemRow>(
          `SELECT m.id AS media_id, m.split, i.id AS item_id,
                  COALESCE(s.parent_id, s.id, i.id) AS title_id
             FROM media m INDEXED BY media_library_listed
             JOIN ${FIRST_ITEM}
             JOIN items i INDEXED BY items_lineage ON i.id = mi.item_id
             LEFT JOIN items s INDEXED BY items_lineage ON s.id = i.parent_id
            WHERE m.library_id = ?`,
        )
        .all(libraryId)
        .map((row) => [row.media_id, row]),
    )
  }

  private genres(itemIds: readonly number[]): ReadonlyMap<number, readonly string[]> {
    return new Map(
      this.database.db
        .prepare<[string], GenresRow>(
          'SELECT id, genres FROM items WHERE id IN (SELECT value FROM json_each(?))',
        )
        .all(JSON.stringify(itemIds))
        .map(({ id, genres }) => [id, parseJsonAs({ json: genres, guard: isStringArray }) ?? []]),
    )
  }

  /**
   * The videos' cards `account` finished or started, read from what it watched and where it stopped
   * alone, never from every file there is: the CROSS JOIN starts it there. What it did with any
   * file of a card counts for the card.
   */
  private viewedFiles({ libraryId, account }: ViewedCardsProps): ViewedCards {
    const rows = this.database.db
      .prepare<[ByAccount, number], FileViewingRow>(
        `SELECT m.id, m.split, x.item_id, ${fileWatched('m')} AS watched,
                (l.save_progress = 1 AND EXISTS (
                  SELECT 1 FROM playback_progress p
                   WHERE p.account_id = @account AND p.media_id = m.id)) AS is_started
           FROM (SELECT pl.media_id FROM plays pl WHERE pl.account_id = @account
                 UNION
                 SELECT p.media_id FROM playback_progress p WHERE p.account_id = @account) seen
           CROSS JOIN media m ON m.id = seen.media_id
           JOIN libraries l ON l.id = m.library_id
           LEFT JOIN media_items x ON x.media_id = m.id
          WHERE m.library_id = ?`,
      )
      .all({ account }, libraryId)
    const cardsOf = (seen: readonly FileViewingRow[]): ReadonlySet<string> =>
      new Set(seen.map(({ id, item_id, split }) => cardKeyOf({ id, itemId: item_id, split })))
    return {
      finished: cardsOf(rows.filter((row) => row.watched === 1)),
      started: cardsOf(rows.filter((row) => row.is_started === 1)),
    }
  }

  /**
   * A show is finished once every episode on disk is watched, and in progress from the first of
   * them until then, or while any has a saved spot.
   */
  private viewedShows({ libraryId, account }: ViewedCardsProps): ViewedCards {
    const rows = this.database.db
      .prepare<[ByAccount, number], ShowViewingRow>(
        showListingSql({
          files: SHOW_FILES.library,
          viewing: SHOW_VIEWING.watched,
          columns: `sh.id, COUNT(DISTINCT f.episode_id) AS episodes,
                    COUNT(DISTINCT CASE WHEN f.watched = 1 THEN f.episode_id END) AS watched,
                    MAX(l.save_progress = 1 AND EXISTS (
                      SELECT 1 FROM playback_progress p
                       WHERE p.account_id = @account AND p.media_id = f.media_id)) AS is_started`,
          tail: 'GROUP BY sh.id',
        }),
      )
      .all({ account }, libraryId)
    const cardsOf = (seen: readonly ShowViewingRow[]): ReadonlySet<string> =>
      new Set(seen.map(({ id }) => showCardOf(id)))
    const isFinished = ({ watched, episodes }: ShowViewingRow): boolean => watched === episodes
    return {
      finished: cardsOf(rows.filter(isFinished)),
      started: cardsOf(
        rows.filter((row) => row.is_started === 1 || (row.watched > 0 && !isFinished(row))),
      ),
    }
  }
}
