import { Inject, Injectable } from '@nestjs/common'
import {
  type Credit,
  isCreditJob,
  isItemType,
  isMatchItemType,
  isStringArray,
  ITEM_IMAGE_KINDS,
  ITEM_TYPES,
  type ItemDetails,
  type ItemSummary,
  type LibraryPictures,
  type LibraryPoster,
  type ItemType,
  type MatchItemType,
  sortTitle,
} from '@raven/core'
import type Sqlite from 'better-sqlite3'
import { CatalogMemo } from '@/db/catalogMemo'
import { DatabaseService } from '@/db/database'
import { parseJsonAs } from '@/db/json'
import { groupBy } from '@/groupBy'
import { under } from '@/media/mediaSql'
import { ItemImagesRepository, lineOf, STORED_IMAGE_SOURCES } from '@/metadata/itemImagesRepository'
import { PictureVersions } from '@/metadata/pictureVersions'
import { ReviewsRepository } from '@/metadata/reviewsRepository'
import { LOCAL } from '@/metadata/localItems'
import { ScoresRepository } from '@/metadata/scoresRepository'
import { PeopleRepository } from '@/people/peopleRepository'
import { ItemStudios } from '@/studios/itemStudios'
import type { FetchedItem, FetchedSaga, MovieExtras } from '@/metadata/tmdbShapes'

type ItemRow = {
  id: number
  type: string
  tmdb_id: string
  parent_id: number | null
  number: number | null
  title: string
  original_title: string | null
  year: number | null
  released: string | null
  ended: string | null
  summary: string | null
  tagline: string | null
  content_rating: string | null
  runtime: number | null
  studio: string | null
  genres: string
  imdb_id: string | null
  fetched_at: string
}

type SummaryRow = {
  id: number
  type: string
  title: string
  year: number | null
  released: string | null
  number: number | null
  parent_number: number | null
  show_id: number | null
  show_title: string | null
}

// A season's own number, or an episode's season's; null for anything else.
const seasonOf = (row: SummaryRow): number | null => {
  if (row.type === ITEM_TYPES.season) return row.number
  return row.type === ITEM_TYPES.episode ? row.parent_number : null
}

// A stored item as matching and refreshing need it.
export type StoredItem = {
  id: number
  type: ItemType
  tmdbId: string
  parentId: number | null
  // A season's or episode's number; null for a movie or show.
  number: number | null
}

const genresOf = (json: string): string[] => parseJsonAs({ json, guard: isStringArray }) ?? []

type MetadataRepositoryFindProps = {
  type: ItemType
  tmdbId: string
}

type MetadataRepositoryChildProps = {
  parentId: number
  number: number
}

type MetadataRepositorySaveProps = { item: FetchedItem; parentId?: number | null }

type MetadataRepositorySaveSeasonProps = {
  showId: number
  number: number
  season: FetchedItem
  episodes: readonly FetchedItem[]
}

type MetadataRepositorySaveShowLogoProps = { itemId: number; logo: string | null }
type MetadataRepositorySaveMovieExtrasProps = { itemId: number } & MovieExtras

type MetadataRepositoryLinkProps = { mediaIds: readonly number[]; itemIds: readonly number[] }

type MetadataRepositoryStaleProps = {
  type: ItemType
  before: string
  recentBefore: string
  releasedAfter: string
}

type MetadataRepositorySummariesProps = {
  ids: readonly number[]
  // The library whose cards these are; null for none, which shows the first library's choice.
  libraryId: number | null
}

type MetadataRepositoryPosterItemsProps = MetadataRepositorySummariesProps

type MetadataRepositoryPicturesProps = {
  id: number
  type: ItemType
  libraryId: number | null
}

type MetadataRepositoryLibraryPostersProps = {
  ids: readonly number[]
  // Whether the caller sees a library.
  sees: (libraryId: number) => boolean
}

type MetadataRepositoryLibraryPicturesProps = { id: number; libraryIds: readonly number[] }

// A stored item's id, and when TMDB was last read for it.
type StoredFetch = { id: number; fetchedAt: string }

// What an episode's row says of it beyond its title.
type EpisodeFacts = {
  summary: string | null
  released: string | null
  runtime: number | null
  stillVersion: string | null
}

// A stored child item, its TMDB id and when TMDB was last read for it.
type StoredChild = { id: number; tmdbId: string; fetchedAt: string }

// A saved season, its number, and its episodes' ids by number.
type SavedSeason = {
  id: number
  number: number
  episodes: Map<number, number>
}

// An item whose saga or title art is still to be asked of TMDB.
type ExtrasDue = { id: number; type: MatchItemType; tmdbId: string }

// An item TMDB is due to be read again for.
type StaleItem = { id: number; tmdbId: string }

// What the clear-up left: the TMDB pictures still used and the items still held.
type ClearedUp = { tmdbPaths: Set<string>; itemIds: Set<number> }

// Which libraries hold a file of each item, by the item's id.
type Holding = ReadonlyMap<number, readonly number[]>

// How many sets of items are remembered with the libraries that hold them.
const HOLDINGS_KEPT = 500

// Movies, shows, seasons and episodes as TMDB describes them, with their people and pictures; their scores are `ScoresRepository`'s.
@Injectable()
export class MetadataRepository {
  private readonly holdings: CatalogMemo<Holding>

  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(ItemImagesRepository) private readonly images: ItemImagesRepository,
    @Inject(PictureVersions) private readonly pictureVersions: PictureVersions,
    @Inject(ScoresRepository) private readonly scores: ScoresRepository,
    @Inject(ReviewsRepository) private readonly reviewsStore: ReviewsRepository,
    @Inject(PeopleRepository) private readonly people: PeopleRepository,
    @Inject(ItemStudios) private readonly studios: ItemStudios,
  ) {
    this.holdings = new CatalogMemo({ catalog: database.catalog, maxEntries: HOLDINGS_KEPT })
  }

  private get db(): Sqlite.Database {
    return this.database.db
  }

  // The stored item for a TMDB id, and when it was fetched.
  find({ type, tmdbId }: MetadataRepositoryFindProps): StoredFetch | null {
    const row = this.db
      .prepare<[string, string], { id: number; fetched_at: string }>(
        'SELECT id, fetched_at FROM items WHERE type = ? AND tmdb_id = ?',
      )
      .get(type, tmdbId)
    return row ? { id: row.id, fetchedAt: row.fetched_at } : null
  }

  // A show's seasons, or a season's episodes, in order.
  childIds(parentId: number): number[] {
    return this.db
      .prepare<[number], { id: number }>(
        'SELECT id FROM items WHERE parent_id = ? ORDER BY number IS NULL, number, id',
      )
      .all(parentId)
      .map((row) => row.id)
  }

  /**
   * A season's episodes, or a show's seasons, by number. Of two with one
   * number, the later wins: TMDB's, once it lists one Raven made up before.
   */
  childNumbers(parentId: number): Map<number, number> {
    return new Map(
      this.db
        .prepare<[number], { id: number; number: number }>(
          'SELECT id, number FROM items WHERE parent_id = ? AND number IS NOT NULL ORDER BY id',
        )
        .all(parentId)
        .map((row) => [row.number, row.id]),
    )
  }

  // The children with a file somewhere beneath them: a show's seasons on disk, a season's episodes on disk.
  childrenOnDisk(parentId: number): ItemSummary[] {
    const ids = this.db
      .prepare<[number], { id: number }>(
        `WITH RECURSIVE ${under('SELECT id, id FROM items WHERE parent_id = ?')}
         SELECT c.id FROM items c
          WHERE c.id IN (SELECT u.root FROM under u JOIN media_items mi ON mi.item_id = u.id)
          ORDER BY c.number IS NULL, c.number, c.id`,
      )
      .all(parentId)
      .map((row) => row.id)
    const summaries = this.summaries({ ids, libraryId: null })
    return ids.flatMap((id) => summaries.get(id) ?? [])
  }

  // Each season's episodes with a file, by season, in one read: what a season card counts.
  episodesOnDisk(seasonIds: readonly number[]): Map<number, number[]> {
    if (seasonIds.length === 0) return new Map()
    const rows = this.db
      .prepare<[string], { season_id: number; episode_id: number }>(
        `SELECT DISTINCT e.parent_id AS season_id, e.id AS episode_id
           FROM items e JOIN media_items mi ON mi.item_id = e.id
          WHERE e.type = '${ITEM_TYPES.episode}' AND e.parent_id IN (SELECT value FROM json_each(?))
          ORDER BY e.number IS NULL, e.number, e.id`,
      )
      .all(JSON.stringify(seasonIds))
    const bySeason = groupBy({ items: rows, key: (row) => row.season_id })
    return new Map(
      [...bySeason].map(([seasonId, episodes]) => [
        seasonId,
        episodes.map((row) => row.episode_id),
      ]),
    )
  }

  // Each episode's runtime in minutes, from TMDB, for those that have one, in one read.
  episodeRuntimes(ids: readonly number[]): Map<number, number> {
    if (ids.length === 0) return new Map()
    return new Map(
      this.db
        .prepare<[string], { id: number; runtime: number }>(
          `SELECT id, runtime FROM shown_items
            WHERE runtime IS NOT NULL AND id IN (SELECT value FROM json_each(?))`,
        )
        .all(JSON.stringify(ids))
        .map((row) => [row.id, row.runtime]),
    )
  }

  // What an episode's row on its season's page shows beside its card, for each episode, in two reads.
  episodeRows(ids: readonly number[]): Map<number, EpisodeFacts> {
    if (ids.length === 0) return new Map()
    const stills = this.images.versions({ ids, kind: ITEM_IMAGE_KINDS.still, libraryId: null })
    return new Map(
      this.db
        .prepare<
          [string],
          { id: number; summary: string | null; released: string | null; runtime: number | null }
        >(
          `SELECT id, summary, released, runtime FROM shown_items
            WHERE id IN (SELECT value FROM json_each(?))`,
        )
        .all(JSON.stringify(ids))
        .map((row) => [
          row.id,
          {
            summary: row.summary,
            released: row.released,
            runtime: row.runtime,
            stillVersion: stills.get(row.id) ?? null,
          },
        ]),
    )
  }

  // The child of `parentId` with `number`: a show's season, or a season's episode.
  child({ parentId, number }: MetadataRepositoryChildProps): StoredChild | null {
    const row = this.db
      .prepare<[number, number], { id: number; tmdb_id: string; fetched_at: string }>(
        'SELECT id, tmdb_id, fetched_at FROM items WHERE parent_id = ? AND number = ? ORDER BY id LIMIT 1',
      )
      .get(parentId, number)
    return row ? { id: row.id, tmdbId: row.tmdb_id, fetchedAt: row.fetched_at } : null
  }

  // Every file linked to the item or to anything under it: a show's, its seasons' and its episodes'.
  mediaUnder(itemId: number): number[] {
    return this.db
      .prepare<[number], { media_id: number }>(
        `WITH RECURSIVE ${under('SELECT id, id FROM items WHERE id = ?')}
         SELECT DISTINCT mi.media_id FROM under u JOIN media_items mi ON mi.item_id = u.id`,
      )
      .all(itemId)
      .map((row) => row.media_id)
  }

  // The item and everything under it: a show, its seasons and their episodes.
  itemsUnder(itemId: number): number[] {
    return this.db
      .prepare<[number], { id: number }>(
        `WITH RECURSIVE ${under('SELECT id, id FROM items WHERE id = ?')} SELECT id FROM under`,
      )
      .all(itemId)
      .map((row) => row.id)
  }

  get(id: number): StoredItem | null {
    const row = this.db
      .prepare<
        [number],
        {
          id: number
          type: string
          tmdb_id: string
          parent_id: number | null
          number: number | null
        }
      >('SELECT id, type, tmdb_id, parent_id, number FROM items WHERE id = ?')
      .get(id)
    return row && isItemType(row.type)
      ? {
          id: row.id,
          type: row.type,
          tmdbId: row.tmdb_id,
          parentId: row.parent_id,
          number: row.number,
        }
      : null
  }

  /**
   * Stores what TMDB said about an item, replacing what was there: its
   * fields, its TMDB pictures, its TMDB score, and its credits, with the
   * people they name. Pictures from beside the media stay.
   */
  save({ item, parentId = null }: MetadataRepositorySaveProps): number {
    return this.db.transaction(() => {
      const row = this.db
        .prepare<unknown[], { id: number }>(
          `INSERT INTO items (type, tmdb_id, parent_id, number, title, original_title, sort_title, year,
                              released, ended, summary, tagline, content_rating, runtime, studio, genres,
                              imdb_id, tvdb_id, fetched_at, saga_tmdb_id, saga_name, saga_checked,
                              logo_checked)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 1)
           ON CONFLICT (type, tmdb_id) DO UPDATE SET
             parent_id = excluded.parent_id, number = excluded.number, title = excluded.title,
             original_title = excluded.original_title, sort_title = excluded.sort_title,
             year = excluded.year, released = excluded.released, ended = excluded.ended,
             summary = excluded.summary, tagline = excluded.tagline,
             content_rating = excluded.content_rating, runtime = excluded.runtime,
             studio = excluded.studio, genres = excluded.genres, imdb_id = excluded.imdb_id,
             tvdb_id = excluded.tvdb_id, fetched_at = excluded.fetched_at,
             saga_tmdb_id = excluded.saga_tmdb_id, saga_name = excluded.saga_name, saga_checked = 1,
             logo_checked = 1
           RETURNING id`,
        )
        .get(
          item.type,
          item.tmdbId,
          parentId,
          item.number,
          item.title,
          item.originalTitle,
          sortTitle(item.title),
          item.year,
          item.released,
          item.ended,
          item.summary,
          item.tagline,
          item.contentRating,
          item.runtime,
          item.studios[0] ?? null,
          JSON.stringify(item.genres),
          item.imdbId,
          item.tvdbId,
          new Date().toISOString(),
          item.saga?.tmdbId ?? null,
          item.saga?.name ?? null,
        )
      if (!row) throw new Error(`Could not store ${item.type} ${item.tmdbId}`)
      const id = row.id

      this.images.replaceSource({
        itemId: id,
        source: STORED_IMAGE_SOURCES.tmdb,
        images: item.images,
      })
      this.scores.saveTmdbRating({ itemId: id, rating: item.rating })
      this.reviewsStore.replace({ itemId: id, reviews: item.reviews })
      this.studios.replace({ itemId: id, names: item.studios })

      this.db.prepare('DELETE FROM credits WHERE item_id = ?').run(id)
      const credit = this.db.prepare(
        `INSERT INTO credits (item_id, person_id, job, role, position) VALUES (?, ?, ?, ?, ?)
         ON CONFLICT (item_id, person_id, job) DO NOTHING`,
      )
      this.people
        .savePeople(item.credits)
        .forEach(({ credit: entry, personId, position }) =>
          credit.run(id, personId, entry.job, entry.role, position),
        )
      return id
    })()
  }

  /**
   * Stores season `number` of a show and its episodes as TMDB lists them, in
   * one transaction, and answers with the season and every episode under it
   * by number, those Raven made up before included.
   */
  saveSeason({ showId, number, season, episodes }: MetadataRepositorySaveSeasonProps): SavedSeason {
    return this.db.transaction(() => {
      const id = this.save({ item: season, parentId: showId })
      episodes.forEach((episode) => this.save({ item: episode, parentId: id }))
      return { id, number, episodes: this.childNumbers(id) }
    })()
  }

  // Sort titles again with the current rule, for items stored under an older one.
  resortTitles(): void {
    const rows = this.db
      .prepare<[], { id: number; title: string; sort_title: string }>(
        'SELECT id, title, sort_title FROM items',
      )
      .all()
    const update = this.db.prepare('UPDATE items SET sort_title = ? WHERE id = ?')
    this.db.transaction(() =>
      rows
        .filter((row) => sortTitle(row.title) !== row.sort_title)
        .forEach((row) => update.run(sortTitle(row.title), row.id)),
    )()
  }

  /**
   * What a card needs for each item, keyed by id, with the pictures
   * `libraryId`'s cards show; with no library, the item's own.
   */
  summaries({ ids, libraryId }: MetadataRepositorySummariesProps): Map<number, ItemSummary> {
    if (ids.length === 0) return new Map()
    const unique = [...new Set(ids)]
    const ratings = this.scores.ratingsFor(unique)
    const rows = this.db
      .prepare<{ ids: string; season: string; episode: string }, SummaryRow>(
        `SELECT i.id, i.type, i.title, i.year, i.released, i.number,
                p.number AS parent_number,
                CASE i.type WHEN @season THEN p.id WHEN @episode THEN g.id END AS show_id,
                CASE i.type WHEN @season THEN p.title WHEN @episode THEN g.title END AS show_title
           FROM shown_items i
           LEFT JOIN shown_items p ON p.id = i.parent_id
           LEFT JOIN shown_items g ON g.id = p.parent_id
          WHERE i.id IN (SELECT value FROM json_each(@ids))`,
      )
      .all({
        ids: JSON.stringify(unique),
        season: ITEM_TYPES.season,
        episode: ITEM_TYPES.episode,
      })
    const posters = this.images.versions({ ids: unique, kind: ITEM_IMAGE_KINDS.poster, libraryId })
    const backdrops = this.images.versions({
      ids: unique,
      kind: ITEM_IMAGE_KINDS.backdrop,
      libraryId,
    })
    return new Map(
      rows.flatMap((row): Array<[number, ItemSummary]> => {
        if (!isItemType(row.type)) return []
        return [
          [
            row.id,
            {
              id: row.id,
              type: row.type,
              title: row.title,
              year: row.year,
              show:
                row.show_id != null && row.show_title != null
                  ? { id: row.show_id, title: row.show_title }
                  : null,
              season: seasonOf(row),
              episode: row.type === ITEM_TYPES.episode ? row.number : null,
              posterVersion: posters.get(row.id) ?? null,
              backdropVersion: backdrops.get(row.id) ?? null,
              ratings: ratings.get(row.id) ?? [],
              released: row.released,
            },
          ],
        ]
      }),
    )
  }

  /**
   * The item whose poster stands for each item: its own, else its parent's,
   * else its grandparent's, so an episode shows its season's poster and a
   * season without one its show's, as `libraryId`'s cards show them. An
   * item with none up the line is left out.
   */
  posterItems({ ids, libraryId }: MetadataRepositoryPosterItemsProps): Map<number, ItemSummary> {
    if (ids.length === 0) return new Map()
    const lines = this.images.lines(ids)
    const summaries = this.summaries({ ids: lines.flatMap(lineOf), libraryId })
    return new Map(
      lines.flatMap((line): Array<[number, ItemSummary]> => {
        const poster = lineOf(line)
          .map((id) => summaries.get(id))
          .find((summary) => summary?.posterVersion != null)
        return poster ? [[line.id, poster]] : []
      }),
    )
  }

  // The saga each of these items belongs to; one in none is left out.
  sagasOf(ids: readonly number[]): Map<number, FetchedSaga> {
    if (ids.length === 0) return new Map()
    return new Map(
      this.db
        .prepare<[string], { id: number; saga_tmdb_id: string; saga_name: string }>(
          `SELECT id, saga_tmdb_id, saga_name FROM items
            WHERE saga_tmdb_id IS NOT NULL AND saga_name IS NOT NULL
              AND id IN (SELECT value FROM json_each(?))`,
        )
        .all(JSON.stringify([...new Set(ids)]))
        .map((row) => [row.id, { tmdbId: row.saga_tmdb_id, name: row.saga_name }]),
    )
  }

  /**
   * Movies stored before Raven kept sagas or logos, and shows stored before
   * it kept logos, which have yet to learn them. Items Raven made up are
   * never fetched, so none of them is listed.
   */
  extrasUnchecked(): ExtrasDue[] {
    return this.db
      .prepare<[string], { id: number; type: string; tmdb_id: string }>(
        `SELECT id, type, tmdb_id FROM items
          WHERE ((type = '${ITEM_TYPES.movie}' AND (saga_checked = 0 OR logo_checked = 0))
                 OR (type = '${ITEM_TYPES.show}' AND logo_checked = 0))
            AND tmdb_id NOT GLOB ?
          ORDER BY id`,
      )
      .all(`${LOCAL}*`)
      .flatMap((row) =>
        isMatchItemType(row.type) ? [{ id: row.id, type: row.type, tmdbId: row.tmdb_id }] : [],
      )
  }

  // Notes the saga a movie belongs to and TMDB's logo for it, or that it has neither.
  saveMovieExtras({ itemId, saga, logo }: MetadataRepositorySaveMovieExtrasProps): void {
    this.db.transaction(() => {
      this.db
        .prepare(
          `UPDATE items SET saga_tmdb_id = ?, saga_name = ?, saga_checked = 1, logo_checked = 1
            WHERE id = ?`,
        )
        .run(saga?.tmdbId ?? null, saga?.name ?? null, itemId)
      this.images.setTmdbLogo({ itemId, logo })
    })()
  }

  // Notes TMDB's logo for a show, or that it has none.
  saveShowLogo({ itemId, logo }: MetadataRepositorySaveShowLogoProps): void {
    this.db.transaction(() => {
      this.db.prepare('UPDATE items SET logo_checked = 1 WHERE id = ?').run(itemId)
      this.images.setTmdbLogo({ itemId, logo })
    })()
  }

  // Each item's summary, else its tagline, as the hero reads it under the title; null where it has neither.
  blurbs(ids: readonly number[]): Map<number, string | null> {
    if (ids.length === 0) return new Map()
    return new Map(
      this.db
        .prepare<[string], { id: number; blurb: string | null }>(
          `SELECT id, COALESCE(NULLIF(summary, ''), NULLIF(tagline, '')) AS blurb
             FROM shown_items WHERE id IN (SELECT value FROM json_each(?))`,
        )
        .all(JSON.stringify([...new Set(ids)]))
        .map((row) => [row.id, row.blurb]),
    )
  }

  /**
   * An item's page, apart from its files, its children, the AI note, its
   * favourite mark, the account's rating, its studios' marks and each
   * library's pictures, which the caller adds.
   */
  details(
    id: number,
  ): Omit<
    ItemDetails,
    'versions' | 'children' | 'aiMatch' | 'favourite' | 'userRating' | 'libraryPictures' | 'studios'
  > | null {
    const row = this.db.prepare<[number], ItemRow>('SELECT * FROM shown_items WHERE id = ?').get(id)
    const summary = this.summaries({ ids: [id], libraryId: null }).get(id)
    if (!row || !summary) return null
    return {
      ...summary,
      tmdbId: row.tmdb_id,
      imdbId: row.imdb_id,
      originalTitle: row.original_title,
      tagline: row.tagline,
      summary: row.summary,
      contentRating: row.content_rating,
      released: row.released,
      ended: row.ended,
      runtime: row.runtime,
      studio: row.studio,
      genres: genresOf(row.genres),
      ...this.pictures({ id, type: summary.type, libraryId: null }),
      credits: this.credits(id),
      reviews: this.reviewsStore.reviews(id),
    }
  }

  /**
   * The versions of the pictures an item's page shows, as `libraryId`
   * shows them; with no library, as the first library that chose any does. An episode has a still where the
   * others have a backdrop.
   */
  private pictures({
    id,
    type,
    libraryId,
  }: MetadataRepositoryPicturesProps): Pick<ItemDetails, 'backdropVersion' | 'logoVersion'> {
    const backdrop =
      type === ITEM_TYPES.episode ? ITEM_IMAGE_KINDS.still : ITEM_IMAGE_KINDS.backdrop
    return {
      backdropVersion:
        this.images.versions({ ids: [id], kind: backdrop, libraryId }).get(id) ?? null,
      logoVersion:
        this.images.versions({ ids: [id], kind: ITEM_IMAGE_KINDS.logo, libraryId }).get(id) ?? null,
    }
  }

  // The pictures an item's page shows in each of `libraryIds`, which can each choose their own.
  libraryPictures({ id, libraryIds }: MetadataRepositoryLibraryPicturesProps): LibraryPictures[] {
    const type = this.get(id)?.type ?? null
    if (type == null) return []
    return libraryIds.map((libraryId) => ({
      libraryId,
      posterVersion:
        this.images.versions({ ids: [id], kind: ITEM_IMAGE_KINDS.poster, libraryId }).get(id) ??
        null,
      ...this.pictures({ id, type, libraryId }),
    }))
  }

  /**
   * The poster each of `ids` shows in each library holding it that `sees`
   * lets through, as Edit images chose it there: one query a library.
   */
  libraryPosters({
    ids,
    sees,
  }: MetadataRepositoryLibraryPostersProps): Map<number, LibraryPoster[]> {
    const holding = this.librariesHoldingEach(ids)
    const libraryIds = [...new Set([...holding.values()].flat())].filter(sees)
    const versions = new Map(
      libraryIds.map((libraryId) => [
        libraryId,
        this.images.versions({ ids, kind: ITEM_IMAGE_KINDS.poster, libraryId }),
      ]),
    )
    return new Map(
      ids.map((id) => [
        id,
        (holding.get(id) ?? []).filter(sees).map((libraryId) => ({
          libraryId,
          posterVersion: versions.get(libraryId)?.get(id) ?? null,
        })),
      ]),
    )
  }

  // An item's credits in page order.
  credits(itemId: number): Credit[] {
    return this.db
      .prepare<
        [number],
        { person_id: number; name: string; job: string; role: string | null; photo: string | null }
      >(
        `SELECT c.person_id, p.name, c.job, c.role, p.photo
           FROM credits c JOIN people p ON p.id = c.person_id
          WHERE c.item_id = ?
          ORDER BY c.position`,
      )
      .all(itemId)
      .flatMap((row): Credit[] =>
        isCreditJob(row.job)
          ? [
              {
                personId: row.person_id,
                name: row.name,
                job: row.job,
                role: row.role,
                photoVersion: this.pictureVersions.photo({ id: row.person_id, photo: row.photo }),
              },
            ]
          : [],
      )
  }

  /**
   * Points each file at its items, replacing whatever it pointed at. A file
   * matched to another movie leaves its split behind, as that split was of
   * the old movie's cards; one matched to the same item again keeps it.
   */
  link({ mediaIds, itemIds }: MetadataRepositoryLinkProps): void {
    this.db.transaction(() => {
      const unsplit = this.db.prepare<{ mediaId: number; itemIds: string }>(
        `UPDATE media SET split = NULL
          WHERE id = @mediaId AND split IS NOT NULL
            AND NOT EXISTS (SELECT 1 FROM media_items
                             WHERE media_id = @mediaId
                               AND item_id IN (SELECT value FROM json_each(@itemIds)))`,
      )
      const clear = this.db.prepare('DELETE FROM media_items WHERE media_id = ?')
      const insert = this.db.prepare(
        'INSERT OR IGNORE INTO media_items (media_id, item_id) VALUES (?, ?)',
      )
      const linked = JSON.stringify(itemIds)
      mediaIds.forEach((mediaId) => {
        unsplit.run({ mediaId, itemIds: linked })
        clear.run(mediaId)
        itemIds.forEach((itemId) => insert.run(mediaId, itemId))
      })
    })()
  }

  unlink(mediaIds: readonly number[]): void {
    this.db
      .prepare('DELETE FROM media_items WHERE media_id IN (SELECT value FROM json_each(?))')
      .run(JSON.stringify(mediaIds))
  }

  /**
   * Items of `type` fetched before `before`, or before `recentBefore` when
   * released after `releasedAfter` or, for a show, while it still airs.
   */
  stale({ type, before, recentBefore, releasedAfter }: MetadataRepositoryStaleProps): StaleItem[] {
    return this.db
      .prepare<[string, string, string, string], { id: number; tmdb_id: string }>(
        `SELECT id, tmdb_id FROM items
          WHERE type = ? AND (fetched_at < ?
                              OR (fetched_at < ? AND (released >= ? OR (type = '${ITEM_TYPES.show}' AND ended IS NULL))))
          ORDER BY fetched_at`,
      )
      .all(type, before, recentBefore, releasedAfter)
      .map((row) => ({ id: row.id, tmdbId: row.tmdb_id }))
  }

  remove(id: number): void {
    this.db.prepare('DELETE FROM items WHERE id = ?').run(id)
  }

  // The libraries holding a file of the item, or of any season or episode under it.
  librariesHolding(itemId: number): readonly number[] {
    return this.librariesHoldingEach([itemId]).get(itemId) ?? []
  }

  /**
   * `librariesHolding` for each item at once; an item no library holds is
   * left out. The CROSS JOINs walk down from the items to their files: for
   * one item, SQLite would rather read every file in library order for the
   * DISTINCT, a hundredth of a second each time on a real library. The same
   * items are asked for at every lock check of a page, so each answer is kept
   * until the libraries change.
   */
  librariesHoldingEach(itemIds: readonly number[]): Holding {
    if (itemIds.length === 0) return new Map()
    const ids = JSON.stringify([...new Set(itemIds)])
    return this.holdings.of({ key: ids, read: () => this.readHolding(ids) })
  }

  // `librariesHoldingEach` as read from the database, of item ids as a JSON list.
  private readHolding(ids: string): Holding {
    const rows = this.db
      .prepare<[string], { root: number; library_id: number }>(
        `WITH RECURSIVE ${under('SELECT value, value FROM json_each(?)')}
         SELECT DISTINCT u.root, m.library_id FROM under u
           CROSS JOIN media_items mi ON mi.item_id = u.id
           CROSS JOIN media m ON m.id = mi.media_id`,
      )
      .all(ids)
    const byItem = groupBy({ items: rows, key: (row) => row.root })
    return new Map(
      [...byItem].map(([itemId, holding]) => [itemId, holding.map((row) => row.library_id)]),
    )
  }

  /**
   * Removes movies with no file, shows and seasons with nothing under them,
   * and people left with no credits, but for those whose filmography was
   * fetched in the last 180 days, so a person someone looked at keeps their
   * page. Returns what is still stored, for the image cache's sweep.
   */
  clearUp(): ClearedUp {
    this.db.transaction(() => {
      this.db
        .prepare(
          `DELETE FROM items WHERE type IN (?, ?)
            AND id NOT IN (SELECT item_id FROM media_items)`,
        )
        .run(ITEM_TYPES.movie, ITEM_TYPES.episode)
      const withNothingUnder = this.db.prepare(
        `DELETE FROM items WHERE type = ?
          AND id NOT IN (SELECT parent_id FROM items WHERE parent_id IS NOT NULL)
          AND id NOT IN (SELECT item_id FROM media_items)`,
      )
      withNothingUnder.run(ITEM_TYPES.season)
      withNothingUnder.run(ITEM_TYPES.show)
      this.images.cards.sweep()
      this.people.sweep()
    })()
    // The set drops the repeats, so SQLite need not sort every picture to.
    const tmdbPaths = new Set(
      this.db
        .prepare<[string, string, string], { ref: string }>(
          `SELECT ref FROM item_images WHERE source IN (?, ?)
           UNION ALL SELECT ref FROM library_item_images
           UNION ALL SELECT ref FROM card_images WHERE source = ?
           UNION ALL SELECT photo AS ref FROM people WHERE photo IS NOT NULL`,
        )
        .all(STORED_IMAGE_SOURCES.tmdb, STORED_IMAGE_SOURCES.chosen, STORED_IMAGE_SOURCES.chosen)
        .map((row) => row.ref),
    )
    const itemIds = new Set(
      this.db
        .prepare<[], { id: number }>('SELECT id FROM items')
        .all()
        .map((row) => row.id),
    )
    return { tmdbPaths, itemIds }
  }
}
