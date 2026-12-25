import { Inject, Injectable } from '@nestjs/common'
import { ITEM_TYPES, type MatchItemType, isMatchItemType } from '@raven/core'
import type Sqlite from 'better-sqlite3'
import { DatabaseService } from '@/db/database'
import { groupBy } from '@/groupBy'
import { LOCAL } from '@/metadata/localItems'

type ItemStudiosReplaceProps = { itemId: number; names: readonly string[] }

// A movie or show in a library, with the studios TMDB names on it, its main one first.
export type HeldTitle = { id: number; type: MatchItemType; libraryId: number; studios: string[] }

type HeldRow = { id: number; type: string; library_id: number }

// A title whose studios TMDB has yet to be asked for.
export type StudiosDue = { id: number; type: MatchItemType; tmdbId: string }

// The networks and companies TMDB names on each movie and show, in `item_studios`.
@Injectable()
export class ItemStudios {
  constructor(@Inject(DatabaseService) private readonly database: DatabaseService) {}

  private get db(): Sqlite.Database {
    return this.database.db
  }

  // Counts an item as asked, so the sweep leaves it be.
  markChecked(itemId: number): void {
    this.db.prepare('UPDATE items SET studios_checked = 1 WHERE id = ?').run(itemId)
  }

  // What TMDB names on an item, in its order, in place of what was there; the item counts as asked.
  replace({ itemId, names }: ItemStudiosReplaceProps): void {
    this.db.transaction(() => {
      this.db.prepare('DELETE FROM item_studios WHERE item_id = ?').run(itemId)
      const insert = this.db.prepare(
        'INSERT INTO item_studios (item_id, position, name) VALUES (?, ?, ?)',
      )
      names.forEach((name, position) => insert.run(itemId, position, name))
      this.markChecked(itemId)
    })()
  }

  // The names on each of `ids`, in TMDB's order; an item with none is left out.
  names(ids: readonly number[]): Map<number, string[]> {
    if (ids.length === 0) return new Map()
    const rows = this.db
      .prepare<[string], { item_id: number; name: string }>(
        `SELECT item_id, name FROM item_studios
          WHERE item_id IN (SELECT value FROM json_each(?))
          ORDER BY item_id, position`,
      )
      .all(JSON.stringify([...new Set(ids)]))
    return new Map(
      [...groupBy({ items: rows, key: (row) => row.item_id })].map(([id, held]) => [
        id,
        held.map((row) => row.name),
      ]),
    )
  }

  /**
   * Every matched movie and show with a file in `libraryIds`, once for each library holding it,
   * the library that got its first file first: a page showing a title once shows that copy.
   * The CROSS JOIN starts from the libraries' files, by index: left to choose, SQLite walked every
   * file's items and read each file's own row for its library. `INDEXED BY` keeps the climb from
   * an episode to its show off the titles' rows, which carry their summaries.
   */
  held(libraryIds: readonly number[]): HeldTitle[] {
    if (libraryIds.length === 0) return []
    const rows = this.db
      .prepare<[string], HeldRow>(
        `WITH linked AS (
           SELECT m.library_id, mi.item_id, MIN(m.id) AS first_file
             FROM media m CROSS JOIN media_items mi ON mi.media_id = m.id
            WHERE m.library_id IN (SELECT value FROM json_each(?))
            GROUP BY m.library_id, mi.item_id
         )
         SELECT t.id, t.type, k.library_id
           FROM linked k
           JOIN items i INDEXED BY items_lineage ON i.id = k.item_id
           LEFT JOIN items s INDEXED BY items_lineage ON s.id = i.parent_id
           JOIN items t INDEXED BY items_lineage ON t.id = COALESCE(s.parent_id, s.id, i.id)
          WHERE t.type IN ('${ITEM_TYPES.movie}', '${ITEM_TYPES.show}')
          GROUP BY t.id, k.library_id
          ORDER BY MIN(k.first_file), t.id`,
      )
      .all(JSON.stringify(libraryIds))
    const names = this.names(rows.map((row) => row.id))
    return rows.flatMap((row) =>
      isMatchItemType(row.type)
        ? [
            {
              id: row.id,
              type: row.type,
              libraryId: row.library_id,
              studios: names.get(row.id) ?? [],
            },
          ]
        : [],
    )
  }

  // Titles stored before Raven kept every studio; items Raven made up are never fetched, so none is listed.
  unchecked(): StudiosDue[] {
    return this.db
      .prepare<[string, string, string], { id: number; type: string; tmdb_id: string }>(
        `SELECT id, type, tmdb_id FROM items
          WHERE type IN (?, ?) AND studios_checked = 0 AND tmdb_id NOT GLOB ?
          ORDER BY id`,
      )
      .all(ITEM_TYPES.movie, ITEM_TYPES.show, `${LOCAL}*`)
      .flatMap((row) =>
        isMatchItemType(row.type) ? [{ id: row.id, type: row.type, tmdbId: row.tmdb_id }] : [],
      )
  }
}
