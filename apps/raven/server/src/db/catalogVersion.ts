import type Sqlite from 'better-sqlite3'

// The SQL function the triggers below call as a row that shapes a listing changes.
const CHANGED_FUNCTION = 'raven_catalog_changed'

const ROW_EVENTS = { insert: 'INSERT', delete: 'DELETE' } as const

type RowEvent = (typeof ROW_EVENTS)[keyof typeof ROW_EVENTS]

const EVERY_ROW_EVENT = Object.values(ROW_EVENTS)

type WatchedTable = {
  table: string
  // Which rows coming and going change what the libraries hold.
  rows: readonly RowEvent[]
  // The columns no `CatalogMemo` reads, whose changes leave every answer standing.
  ignored: readonly string[]
}

/**
 * What the remembered answers are read from. A column added later is watched unless it is named
 * here as ignored, so forgetting one costs a reread, never a stale listing. No viewing table is
 * here: nothing an account watched, kept or favoured may be remembered.
 */
const WATCHED_TABLES = [
  {
    table: 'media',
    rows: EVERY_ROW_EVENT,
    ignored: [
      'thumbnail',
      'tracks',
      'chapters',
      'keyframes',
      'markers',
      'markers_version',
      'mtime_ms',
      'probed',
      'probe_error',
    ],
  },
  { table: 'media_items', rows: EVERY_ROW_EVENT, ignored: [] },
  {
    table: 'items',
    rows: EVERY_ROW_EVENT,
    ignored: [
      'fetched_at',
      'omdb_fetched_at',
      'mdblist_fetched_at',
      'saga_checked',
      'logo_checked',
      'studios_checked',
    ],
  },
  { table: 'item_overrides', rows: EVERY_ROW_EVENT, ignored: [] },
  { table: 'item_studios', rows: EVERY_ROW_EVENT, ignored: [] },
  { table: 'ratings', rows: EVERY_ROW_EVENT, ignored: ['votes'] },
  {
    table: 'tracks',
    rows: EVERY_ROW_EVENT,
    ignored: [
      'loudness_state',
      'loudness_version',
      'replaygain_gain',
      'replaygain_peak',
      'replaygain_source',
    ],
  },
  {
    table: 'albums',
    rows: EVERY_ROW_EVENT,
    ignored: [
      'replaygain_gain',
      'replaygain_peak',
      'replaygain_source',
      'fetched_at',
      'matched_at',
    ],
  },
  {
    table: 'libraries',
    rows: EVERY_ROW_EVENT,
    ignored: [
      'full_scanned_at',
      'quick_scanned_at',
      'ratings_refresh_started_at',
      'ratings_refresh_total',
      'ratings_refreshed_at',
    ],
  },
  { table: 'credits', rows: EVERY_ROW_EVENT, ignored: [] },
  /**
   * A person matters once a title on disk credits them, which `credits` tells, so the people a
   * Requests page brings in with no such title change nothing.
   */
  {
    table: 'people',
    rows: [],
    ignored: [
      'imdb_id',
      'birthday',
      'deathday',
      'place_of_birth',
      'biography',
      'known_for',
      'filmography_fetched_at',
    ],
  },
] as const satisfies readonly WatchedTable[]

type TriggersForProps = { db: Sqlite.Database; watched: WatchedTable }

/**
 * The triggers over one table, kept in the connection's own temporary schema: the database file
 * is left as it was, for the other release that may be reading it. An update counts only when a
 * watched column's value really changed, so a title fetched again to the same words does not.
 */
const triggersFor = ({ db, watched: { table, rows, ignored } }: TriggersForProps): string[] => {
  const columns = db
    .prepare<[string], { name: string }>('SELECT name FROM pragma_table_info(?)')
    .all(table)
    .map(({ name }) => name)
    .filter((name) => !ignored.includes(name))
  const call = `BEGIN SELECT ${CHANGED_FUNCTION}(); END`
  const changed = columns.map((name) => `OLD."${name}" IS NOT NEW."${name}"`).join(' OR ')
  return [
    ...rows.map(
      (event) =>
        `CREATE TEMP TRIGGER raven_catalog_${table}_${event} AFTER ${event} ON main.${table} ${call}`,
    ),
    `CREATE TEMP TRIGGER raven_catalog_${table}_UPDATE AFTER UPDATE ON main.${table}
       WHEN ${changed} ${call}`,
  ]
}

/**
 * Tells one state of the libraries from the next, so an answer read from them can be used again
 * until they change. It counts this connection's own writes to the tables listings are read from,
 * and reads SQLite's `data_version` for anyone else's: while a release drains, both slots write.
 */
export class CatalogVersion {
  private writes = 0
  private readonly others: Sqlite.Statement<[], number>

  constructor(private readonly db: Sqlite.Database) {
    db.function(CHANGED_FUNCTION, () => {
      this.writes += 1
      return null
    })
    WATCHED_TABLES.flatMap((watched) => triggersFor({ db, watched })).forEach((trigger) =>
      db.exec(trigger),
    )
    this.others = db.prepare<[], number>('PRAGMA data_version').pluck()
  }

  // Null inside a transaction, whose writes may yet be rolled back: what is read there is not to be kept.
  current(): string | null {
    return this.db.inTransaction ? null : `${this.writes}.${this.others.get() ?? 0}`
  }
}
