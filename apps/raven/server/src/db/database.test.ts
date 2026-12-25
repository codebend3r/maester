import { existsSync } from 'node:fs'
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { BUG_REPORT_STATUSES, ITEM_TYPES } from '@raven/core'
import Sqlite from 'better-sqlite3'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { readServerConfig } from '@/config'
import { adoptLegacyDatabase, DatabaseService } from '@/db/database'
import { MIGRATIONS } from '@/db/migrations'
import { VIEWING_ACCOUNTS } from '@/media/viewingAccountKeys'
import { PLAY_KINDS } from '@/media/watchedRepository'
import { CARD_IMAGE_SOURCES } from '@/metadata/cardImages'
import { LOUDNESS_STATES, REPLAYGAIN_SOURCES } from '@/music/loudness'
import { COVER_PICKS, COVER_SOURCES } from '@/music/musicCoverStore'

// A kind of play the `plays.kind` CHECK refuses.
const UNKNOWN_PLAY_KIND = 'bogus'

describe('the database file', () => {
  const state = { dir: '' }
  const at = (name: string): string => join(state.dir, name)
  const files = async (): Promise<string[]> => (await readdir(state.dir)).toSorted()
  type SeedProps = { names: string[] }

  const seed = async ({ names }: SeedProps): Promise<void> => {
    await Promise.all(names.map((name) => writeFile(at(name), name)))
  }

  beforeEach(async () => {
    state.dir = await mkdtemp(join(tmpdir(), 'raven-db-'))
  })

  afterEach(async () => {
    await rm(state.dir, { recursive: true, force: true })
  })

  it("opens weirwood's database under raven's name, rows and all", () => {
    const legacy = new Sqlite(at('weirwood.db'))
    legacy.exec("CREATE TABLE marker (note TEXT); INSERT INTO marker VALUES ('kept')")
    legacy.close()
    const database = new DatabaseService({ ...readServerConfig({}), dataDir: state.dir })
    expect(database.db.prepare('SELECT note FROM marker').get()).toEqual({ note: 'kept' })
    database.onModuleDestroy()
    expect(existsSync(at('weirwood.db'))).toBe(false)
  })

  it('moves the WAL and shared-memory files with it', async () => {
    await seed({ names: ['weirwood.db', 'weirwood.db-wal', 'weirwood.db-shm'] })
    adoptLegacyDatabase({ dataDir: state.dir })
    expect(await files()).toEqual(['raven.db', 'raven.db-shm', 'raven.db-wal'])
    expect(await readFile(at('raven.db-wal'), 'utf8')).toBe('weirwood.db-wal')
  })

  it('never replaces a raven.db that is already there', async () => {
    await writeFile(at('raven.db'), 'new')
    await writeFile(at('weirwood.db'), 'old')
    adoptLegacyDatabase({ dataDir: state.dir })
    expect(await files()).toEqual(['raven.db', 'weirwood.db'])
    expect(await readFile(at('raven.db'), 'utf8')).toBe('new')
  })

  it('replaces an empty raven.db, which holds no database yet', async () => {
    await writeFile(at('raven.db'), '')
    await writeFile(at('weirwood.db'), 'old')
    adoptLegacyDatabase({ dataDir: state.dir })
    expect(await files()).toEqual(['raven.db'])
    expect(await readFile(at('raven.db'), 'utf8')).toBe('old')
  })

  it('finishes a move that stopped before the database itself', async () => {
    await seed({ names: ['raven.db-wal', 'weirwood.db'] })
    adoptLegacyDatabase({ dataDir: state.dir })
    expect(await files()).toEqual(['raven.db', 'raven.db-wal'])
  })

  it('leaves an empty data folder empty', async () => {
    adoptLegacyDatabase({ dataDir: state.dir })
    expect(await files()).toEqual([])
  })
})

describe('migrations', () => {
  const state = { dir: '' }

  beforeEach(async () => {
    state.dir = await mkdtemp(join(tmpdir(), 'raven-migrate-'))
  })

  afterEach(async () => {
    await rm(state.dir, { recursive: true, force: true })
  })

  it('gives a library made before settings existed the default settings', () => {
    const before = new Sqlite(join(state.dir, 'raven.db'))
    MIGRATIONS.slice(0, 2).forEach((sql) => before.exec(sql))
    before.pragma('user_version = 2')
    before.exec(
      "INSERT INTO libraries (name, created_at) VALUES ('Old', '2026-01-01T00:00:00.000Z')",
    )
    before.close()

    const database = new DatabaseService({ ...readServerConfig({}), dataDir: state.dir })
    expect(
      database.db
        .prepare('SELECT save_progress, pinned, sort, view_mode, group_by FROM libraries')
        .get(),
    ).toEqual({
      save_progress: 1,
      pinned: 1,
      sort: 'title',
      view_mode: 'grid',
      group_by: 'resolution',
    })
    database.onModuleDestroy()
  })

  it('gives a library made before ratings sources the Metacritic one, by way of TMDB', () => {
    const before = new Sqlite(join(state.dir, 'raven.db'))
    MIGRATIONS.slice(0, 8).forEach((sql) => before.exec(sql))
    before.pragma('user_version = 8')
    before.exec(
      "INSERT INTO libraries (name, created_at, kind) VALUES ('Films', '2026-01-01T00:00:00.000Z', 'movies')",
    )
    before.close()
    const database = new DatabaseService({ ...readServerConfig({}), dataDir: state.dir })
    expect(database.db.prepare('SELECT ratings_source FROM libraries').get()).toEqual({
      ratings_source: 'metacritic',
    })
    expect(database.db.prepare('SELECT COUNT(*) AS reviews FROM reviews').get()).toEqual({
      reviews: 0,
    })
    database.onModuleDestroy()
  })

  it('turns matching on for Movies and TV libraries and off for the rest', () => {
    const before = new Sqlite(join(state.dir, 'raven.db'))
    MIGRATIONS.slice(0, 7).forEach((sql) => before.exec(sql))
    before.pragma('user_version = 7')
    const library = before.prepare(
      "INSERT INTO libraries (name, created_at, kind) VALUES (?, '2026-01-01T00:00:00.000Z', ?)",
    )
    const media = before.prepare(
      `INSERT INTO media (library_id, path, file_name, folder, title, container, size, mtime_ms, added_at)
       VALUES (?, ?, 'x.mkv', '', 'x', 'mkv', 1, 1, '2026-01-01T00:00:00.000Z')`,
    )
    media.run(library.run('Films', 'movies').lastInsertRowid, '/films/x.mkv')
    media.run(library.run('Clips', 'other').lastInsertRowid, '/clips/x.mkv')
    before.close()

    const database = new DatabaseService({ ...readServerConfig({}), dataDir: state.dir })
    expect(database.db.prepare('SELECT path, match, year FROM media ORDER BY path').all()).toEqual([
      { path: '/clips/x.mkv', match: 'off', year: null },
      { path: '/films/x.mkv', match: 'pending', year: null },
    ])
    expect(database.db.prepare('SELECT COUNT(*) AS items FROM items').get()).toEqual({ items: 0 })
    database.onModuleDestroy()
  })

  it('clears album years and dates no release can have, so MusicBrainz is asked again', () => {
    const last = MIGRATIONS.findIndex((sql) => sql.includes('WHERE year < 1877'))
    const before = new Sqlite(join(state.dir, 'raven.db'))
    MIGRATIONS.slice(0, last).forEach((sql) => before.exec(sql))
    before.pragma(`user_version = ${last}`)
    before.exec(
      "INSERT INTO libraries (name, created_at, kind) VALUES ('Music', '2026-01-01T00:00:00.000Z', 'music')",
    )
    const album = before.prepare(
      `INSERT INTO albums (library_id, album_key, title, sort_title, year, original_year, release_date, added_at, fetched_at)
       VALUES (1, ?, ?, ?, ?, ?, ?, '2026-01-01T00:00:00.000Z', '2026-01-02T00:00:00.000Z')`,
    )
    album.run('queen', 'Greatest Hits', 'Greatest Hits', 6, 6, null)
    album.run('gucci', 'Against All Odds', 'Against All Odds', 2026, 2026, '2026-10-16')
    album.run('bad-date', 'Old', 'Old', 1999, null, '1066-10-14')
    before.close()

    const database = new DatabaseService({ ...readServerConfig({}), dataDir: state.dir })
    expect(
      database.db
        .prepare(
          'SELECT album_key, year, original_year, release_date, fetched_at FROM albums ORDER BY id',
        )
        .all(),
    ).toEqual([
      { album_key: 'queen', year: null, original_year: null, release_date: null, fetched_at: null },
      {
        album_key: 'gucci',
        year: 2026,
        original_year: 2026,
        release_date: '2026-10-16',
        fetched_at: '2026-01-02T00:00:00.000Z',
      },
      {
        album_key: 'bad-date',
        year: 1999,
        original_year: null,
        release_date: null,
        fetched_at: null,
      },
    ])
    database.onModuleDestroy()
  })

  it('probes every HDR file again, and only those, to find Dolby Vision profile 5', () => {
    const last = MIGRATIONS.findIndex((sql) => sql.includes('dolby_vision_only INTEGER'))
    const before = new Sqlite(join(state.dir, 'raven.db'))
    MIGRATIONS.slice(0, last).forEach((sql) => before.exec(sql))
    before.pragma(`user_version = ${last}`)
    before.exec(
      "INSERT INTO libraries (name, created_at, kind) VALUES ('TV', '2026-01-01T00:00:00.000Z', 'tv')",
    )
    const file = before.prepare(
      `INSERT INTO media (library_id, path, file_name, folder, title, container, size, mtime_ms, probed, hdr, added_at)
       VALUES (1, ?, ?, '', ?, 'mkv', 1, 1, 1, ?, '2026-01-01T00:00:00.000Z')`,
    )
    file.run('/tv/hdr.mkv', 'hdr.mkv', 'hdr', 1)
    file.run('/tv/sdr.mkv', 'sdr.mkv', 'sdr', 0)
    before.close()

    const database = new DatabaseService({ ...readServerConfig({}), dataDir: state.dir })
    expect(
      database.db.prepare('SELECT title, probed, dolby_vision_only FROM media ORDER BY id').all(),
    ).toEqual([
      { title: 'hdr', probed: 0, dolby_vision_only: 0 },
      { title: 'sdr', probed: 1, dolby_vision_only: 0 },
    ])
    database.onModuleDestroy()
  })

  it('gives a library made before folder layouts the auto layout, and its paths none yet', () => {
    const before = new Sqlite(join(state.dir, 'raven.db'))
    MIGRATIONS.slice(0, 18).forEach((sql) => before.exec(sql))
    before.pragma('user_version = 18')
    before.exec(
      "INSERT INTO libraries (name, created_at) VALUES ('Anime', '2026-01-01T00:00:00.000Z')",
    )
    before.exec(
      "INSERT INTO library_paths (library_id, path, position) VALUES (1, '/media/Anime', 0)",
    )
    before.close()

    const database = new DatabaseService({ ...readServerConfig({}), dataDir: state.dir })
    expect(database.db.prepare('SELECT folder_layout FROM libraries').get()).toEqual({
      folder_layout: 'auto',
    })
    expect(database.db.prepare('SELECT layout, group_folders FROM library_paths').get()).toEqual({
      layout: null,
      group_folders: 0,
    })
    database.onModuleDestroy()
  })

  it("adds the AI lookup's decisions, none yet, gone with their library", () => {
    const before = new Sqlite(join(state.dir, 'raven.db'))
    MIGRATIONS.slice(0, 19).forEach((sql) => before.exec(sql))
    before.pragma('user_version = 19')
    before.exec(
      "INSERT INTO libraries (name, created_at) VALUES ('TV', '2026-01-01T00:00:00.000Z')",
    )
    before.close()

    const database = new DatabaseService({ ...readServerConfig({}), dataDir: state.dir })
    const count = () => database.db.prepare('SELECT COUNT(*) AS decisions FROM ai_decisions').get()
    expect(count()).toEqual({ decisions: 0 })
    database.db
      .prepare(
        `INSERT INTO ai_decisions (library_id, place, tmdb_id, title, year, poster, confidence, reason, model, decided_at)
         VALUES (1, 'Archie', NULL, NULL, NULL, NULL, 'low', 'Nothing fits.', 'claude-haiku-5-5', '2026-10-13T00:00:00.000Z')`,
      )
      .run()
    expect(count()).toEqual({ decisions: 1 })
    database.db.prepare('DELETE FROM libraries WHERE id = 1').run()
    expect(count()).toEqual({ decisions: 0 })
    database.onModuleDestroy()
  })

  it("gives every library its type's icon, and sends Sporting events files to be matched", () => {
    const before = new Sqlite(join(state.dir, 'raven.db'))
    MIGRATIONS.slice(0, 20).forEach((sql) => before.exec(sql))
    before.pragma('user_version = 20')
    const library = before.prepare(
      "INSERT INTO libraries (name, created_at, kind) VALUES (?, '2026-01-01T00:00:00.000Z', ?)",
    )
    const media = before.prepare(
      `INSERT INTO media (library_id, path, file_name, folder, title, container, size, mtime_ms, added_at, match)
       VALUES (?, ?, 'x.mkv', '', 'x', 'mkv', 1, 1, '2026-01-01T00:00:00.000Z', 'off')`,
    )
    media.run(library.run('UFC', 'sports').lastInsertRowid, '/ufc/x.mkv')
    media.run(library.run('Clips', 'youtube').lastInsertRowid, '/clips/x.mkv')
    before.close()

    const database = new DatabaseService({ ...readServerConfig({}), dataDir: state.dir })
    expect(database.db.prepare('SELECT name, icon FROM libraries ORDER BY id').all()).toEqual([
      { name: 'UFC', icon: null },
      { name: 'Clips', icon: null },
    ])
    expect(database.db.prepare('SELECT path, match FROM media ORDER BY path').all()).toEqual([
      { path: '/clips/x.mkv', match: 'off' },
      { path: '/ufc/x.mkv', match: 'pending' },
    ])
    database.onModuleDestroy()
  })

  it('keeps showing the edits made before shown_items read them by key', () => {
    const before = new Sqlite(join(state.dir, 'raven.db'))
    MIGRATIONS.slice(0, 22).forEach((sql) => before.exec(sql))
    before.pragma('user_version = 22')
    before.exec(
      `INSERT INTO items (id, type, tmdb_id, title, sort_title, year, tagline, fetched_at)
       VALUES (1, 'movie', '19995', 'Avatar', 'avatar', 2009, 'Enter the world.', '2026-01-01T00:00:00.000Z')`,
    )
    before.exec(
      `INSERT INTO item_overrides (item_id, title, sort_title, tagline)
       VALUES (1, 'Avatar (Theatrical Cut)', 'avatar theatrical cut', '')`,
    )
    before.close()

    const database = new DatabaseService({ ...readServerConfig({}), dataDir: state.dir })
    expect(
      database.db.prepare('SELECT title, sort_title, year, tagline FROM shown_items').get(),
    ).toEqual({
      title: 'Avatar (Theatrical Cut)',
      sort_title: 'avatar theatrical cut',
      year: 2009,
      tagline: null,
    })
    database.onModuleDestroy()
  })

  it("indexes each library's unmatched files, and its probed files by their frame", () => {
    const before = new Sqlite(join(state.dir, 'raven.db'))
    MIGRATIONS.slice(0, 23).forEach((sql) => before.exec(sql))
    before.pragma('user_version = 23')
    const libraryId = before
      .prepare(
        "INSERT INTO libraries (name, created_at, kind) VALUES ('Movies', '2026-01-01T00:00:00.000Z', 'movies')",
      )
      .run().lastInsertRowid
    before
      .prepare(
        `INSERT INTO media (library_id, path, file_name, folder, title, container, size, mtime_ms, added_at, width, height)
         VALUES (?, '/m/x.mkv', 'x.mkv', '', 'x', 'mkv', 1, 1, '2026-01-01T00:00:00.000Z', 3840, 2160)`,
      )
      .run(libraryId)
    before.close()

    const database = new DatabaseService({ ...readServerConfig({}), dataDir: state.dir })
    const indexed = (index: string) => ({
      columns: database.db
        .prepare<[string], { name: string }>('SELECT name FROM pragma_index_info(?) ORDER BY seqno')
        .all(index)
        .map((column) => column.name),
      isPartial: !!(
        database.db
          .prepare<[string], { partial: number }>(
            "SELECT partial FROM pragma_index_list('media') WHERE name = ?",
          )
          .get(index)?.partial ?? 0
      ),
    })
    expect(indexed('media_library_unmatched')).toEqual({ columns: ['library_id'], isPartial: true })
    expect(indexed('media_library_probed')).toEqual({
      columns: ['library_id', 'width', 'height'],
      isPartial: true,
    })
    expect(database.db.prepare('SELECT path, match, width, height FROM media').all()).toEqual([
      { path: '/m/x.mkv', match: 'pending', width: 3840, height: 2160 },
    ])
    database.onModuleDestroy()
  })

  it('gives a library made before scan times were kept none yet', () => {
    const before = new Sqlite(join(state.dir, 'raven.db'))
    MIGRATIONS.slice(0, 25).forEach((sql) => before.exec(sql))
    before.pragma('user_version = 25')
    before.exec(
      "INSERT INTO libraries (name, created_at) VALUES ('Movies', '2026-01-01T00:00:00.000Z')",
    )
    before.close()

    const database = new DatabaseService({ ...readServerConfig({}), dataDir: state.dir })
    expect(
      database.db.prepare('SELECT full_scanned_at, quick_scanned_at FROM libraries').get(),
    ).toEqual({ full_scanned_at: null, quick_scanned_at: null })
    database.onModuleDestroy()
  })

  it('kinds the plays, moves the old default to 95 and drops the spots a watched play would have cleared', () => {
    const before = new Sqlite(join(state.dir, 'raven.db'))
    MIGRATIONS.slice(0, 24).forEach((sql) => before.exec(sql))
    before.pragma('user_version = 24')
    const library = before.prepare(
      `INSERT INTO libraries (name, created_at, watched_percent) VALUES (?, '2026-01-01T00:00:00.000Z', ?)`,
    )
    const standard = Number(library.run('Standard', 90).lastInsertRowid)
    const lenient = Number(library.run('Lenient', 80).lastInsertRowid)
    const file = before.prepare(
      `INSERT INTO media (library_id, path, file_name, folder, title, container, size, mtime_ms, added_at, duration)
       VALUES (?, ?, ?, '', ?, 'mkv', 1, 1, '2026-01-01T00:00:00.000Z', ?)`,
    )
    type AddProps = {
      libraryId: number
      name: string
      duration: number | null
    }

    const add = ({ libraryId, name, duration }: AddProps) =>
      Number(file.run(libraryId, `/${name}.mkv`, `${name}.mkv`, name, duration).lastInsertRowid)
    const between = add({ libraryId: standard, name: 'between', duration: 100 })
    const past = add({ libraryId: standard, name: 'past', duration: 100 })
    const lenientPast = add({ libraryId: lenient, name: 'lenient', duration: 100 })
    const lenientBefore = add({ libraryId: lenient, name: 'lenient-before', duration: 100 })
    const unknown = add({ libraryId: standard, name: 'unknown', duration: null })
    const progress = before.prepare(
      "INSERT INTO playback_progress (media_id, position, updated_at) VALUES (?, ?, '2026-01-01T00:00:00.000Z')",
    )
    progress.run(between, 92)
    progress.run(past, 95)
    progress.run(lenientPast, 80)
    progress.run(lenientBefore, 79)
    progress.run(unknown, 5000)
    before
      .prepare(
        "INSERT INTO plays (media_id, played_at, furthest) VALUES (?, '2026-01-01T00:00:00.000Z', 91)",
      )
      .run(between)
    before.close()

    const database = new DatabaseService({ ...readServerConfig({}), dataDir: state.dir })
    expect(database.db.prepare('SELECT kind, furthest FROM plays').all()).toEqual([
      { kind: 'played', furthest: 91 },
    ])
    expect(
      database.db.prepare('SELECT name, watched_percent FROM libraries ORDER BY id').all(),
    ).toEqual([
      { name: 'Standard', watched_percent: 95 },
      { name: 'Lenient', watched_percent: 80 },
    ])
    expect(
      database.db.prepare('SELECT media_id FROM playback_progress ORDER BY media_id').all(),
    ).toEqual([{ media_id: between }, { media_id: lenientBefore }, { media_id: unknown }])
    expect(() =>
      database.db
        .prepare("INSERT INTO plays (media_id, played_at, kind) VALUES (?, 'x', 'skipped')")
        .run(between),
    ).toThrow()
    database.onModuleDestroy()
  })

  it("marks the scores kept before as OMDb's, and TMDB's as TMDB's", () => {
    const before = new Sqlite(join(state.dir, 'raven.db'))
    MIGRATIONS.slice(0, 28).forEach((sql) => before.exec(sql))
    before.pragma('user_version = 28')
    before.exec(
      `INSERT INTO items (id, type, tmdb_id, title, sort_title, fetched_at, omdb_fetched_at)
       VALUES (1, 'movie', '603', 'The Matrix', 'matrix', '2026-01-01', '2026-01-02');
       INSERT INTO ratings (item_id, source, value, votes) VALUES
         (1, 'tmdb', 8.2, 100), (1, 'imdb', 8.7, NULL), (1, 'letterboxd', 8.3, NULL);`,
    )
    before.close()

    const database = new DatabaseService({ ...readServerConfig({}), dataDir: state.dir })
    expect(
      database.db.prepare('SELECT source, provider FROM ratings ORDER BY source').all(),
    ).toEqual([
      { source: 'imdb', provider: 'omdb' },
      { source: 'letterboxd', provider: 'omdb' },
      { source: 'tmdb', provider: 'tmdb' },
    ])
    expect(
      database.db.prepare('SELECT omdb_fetched_at, mdblist_fetched_at FROM items').get(),
    ).toEqual({ omdb_fetched_at: '2026-01-02', mdblist_fetched_at: null })
    database.onModuleDestroy()
  })

  it('gives every viewing row to the local account, leaving out rows whose video or title is gone', () => {
    const before = new Sqlite(join(state.dir, 'raven.db'))
    // The version just before the account migration.
    const shipped = 30
    MIGRATIONS.slice(0, shipped).forEach((sql) => before.exec(sql))
    before.pragma(`user_version = ${shipped}`)
    before
      .prepare(
        `INSERT INTO items (id, type, tmdb_id, title, sort_title, fetched_at)
         VALUES (1, ?, '700', 'Andor', 'andor', '2026-01-01')`,
      )
      .run(ITEM_TYPES.show)
    before.exec(
      `INSERT INTO libraries (id, name, created_at) VALUES (1, 'Movies', '2026-01-01T00:00:00.000Z');
       INSERT INTO media (id, library_id, path, file_name, folder, title, container, size, mtime_ms, added_at)
       VALUES (1, 1, '/m/Heat.mkv', 'Heat.mkv', '', 'Heat', 'mkv', 1, 1, '2026-01-01T00:00:00.000Z');
       INSERT INTO playback_progress (media_id, position, updated_at) VALUES (1, 30, '2026-01-02');
       INSERT INTO favourites (media_id, added_at) VALUES (1, '2026-01-03');
       INSERT INTO item_favourites (item_id, added_at) VALUES (1, '2026-01-04');`,
    )
    // An old database that once ran without foreign keys can hold rows whose video or title is gone.
    before.pragma('foreign_keys = OFF')
    before.exec(
      `INSERT INTO playback_progress (media_id, position, updated_at) VALUES (99, 30, '2026-01-02');
       INSERT INTO favourites (media_id, added_at) VALUES (99, '2026-01-03');
       INSERT INTO item_favourites (item_id, added_at) VALUES (99, '2026-01-04');`,
    )
    const play = before.prepare(
      "INSERT INTO plays (media_id, played_at, furthest, kind) VALUES (1, '2026-01-05', 60, ?)",
    )
    play.run(PLAY_KINDS.played)
    play.run(PLAY_KINDS.marked)
    before.close()

    const database = new DatabaseService({ ...readServerConfig({}), dataDir: state.dir })
    const { db } = database
    expect(db.pragma('foreign_key_check')).toEqual([])
    const local = { account_id: VIEWING_ACCOUNTS.local }
    expect(
      db.prepare('SELECT account_id, media_id, position FROM playback_progress').all(),
    ).toEqual([{ ...local, media_id: 1, position: 30 }])
    expect(db.prepare('SELECT account_id, media_id, added_at FROM favourites').all()).toEqual([
      { ...local, media_id: 1, added_at: '2026-01-03' },
    ])
    expect(db.prepare('SELECT account_id, item_id, added_at FROM item_favourites').all()).toEqual([
      { ...local, item_id: 1, added_at: '2026-01-04' },
    ])
    expect(db.prepare('SELECT account_id, kind FROM plays ORDER BY id').all()).toEqual([
      { ...local, kind: PLAY_KINDS.played },
      { ...local, kind: PLAY_KINDS.marked },
    ])
    expect(() =>
      db
        .prepare(
          "INSERT INTO plays (account_id, media_id, played_at, kind) VALUES (?, 1, '2026-01-06', ?)",
        )
        .run(VIEWING_ACCOUNTS.local, UNKNOWN_PLAY_KIND),
    ).toThrow()
    db.prepare('DELETE FROM media WHERE id = 1').run()
    expect(
      db
        .prepare(
          `SELECT (SELECT COUNT(*) FROM playback_progress) AS spots,
                  (SELECT COUNT(*) FROM favourites) AS favourites,
                  (SELECT COUNT(*) FROM plays) AS plays`,
        )
        .get(),
    ).toEqual({ spots: 0, favourites: 0, plays: 0 })
    db.prepare('DELETE FROM items WHERE id = 1').run()
    expect(db.prepare('SELECT COUNT(*) AS rows FROM item_favourites').get()).toEqual({ rows: 0 })
    expect(db.pragma('foreign_key_check')).toEqual([])
    database.onModuleDestroy()
  })

  it('adds bug reports, none yet, each kept as valid JSON', () => {
    const before = new Sqlite(join(state.dir, 'raven.db'))
    MIGRATIONS.slice(0, 31).forEach((sql) => before.exec(sql))
    before.pragma('user_version = 31')
    before.close()

    const database = new DatabaseService({ ...readServerConfig({}), dataDir: state.dir })
    const count = () => database.db.prepare('SELECT COUNT(*) AS reports FROM bug_reports').get()
    expect(count()).toEqual({ reports: 0 })
    const insert = database.db.prepare(
      `INSERT INTO bug_reports (account_id, media_id, title, summary, status, diagnostics, created_at, updated_at)
       VALUES (?, NULL, 'Heat', 'It stopped.', ?, ?, '2026-10-20', '2026-10-20')`,
    )
    insert.run(VIEWING_ACCOUNTS.local, BUG_REPORT_STATUSES.new, '{"problems":[]}')
    expect(count()).toEqual({ reports: 1 })
    expect(() => insert.run(VIEWING_ACCOUNTS.local, BUG_REPORT_STATUSES.new, 'not json')).toThrow()
    database.onModuleDestroy()
  })

  it('adds a keyframes column, empty, beside the tracks of a version-32 database', () => {
    const before = new Sqlite(join(state.dir, 'raven.db'))
    MIGRATIONS.slice(0, 32).forEach((sql) => before.exec(sql))
    before.pragma('user_version = 32')
    before.exec(
      `INSERT INTO libraries (id, name, created_at) VALUES (1, 'Test', '2026-01-01');
       INSERT INTO media (id, library_id, path, file_name, folder, title, container, size, mtime_ms, added_at)
       VALUES (1, 1, '/m/a.mkv', 'a.mkv', '/m', 'a', 'mkv', 1, 1, '2026-01-01');`,
    )
    before.close()

    const database = new DatabaseService({ ...readServerConfig({}), dataDir: state.dir })
    expect(database.db.pragma('user_version', { simple: true })).toBe(MIGRATIONS.length)
    expect(database.db.prepare('SELECT keyframes FROM media').get()).toEqual({ keyframes: null })
    database.onModuleDestroy()
  })

  it('moves the libraries still on TMDB scores to Metacritic, keeping any other choice', () => {
    const before = new Sqlite(join(state.dir, 'raven.db'))
    MIGRATIONS.slice(0, 35).forEach((sql) => before.exec(sql))
    before.pragma('user_version = 35')
    before.exec(
      `INSERT INTO libraries (id, name, created_at, ratings_source) VALUES (1, 'Films', '2026-01-01', 'tmdb');
       INSERT INTO libraries (id, name, created_at, ratings_source) VALUES (2, 'Shows', '2026-01-01', 'imdb');`,
    )
    before.close()

    const database = new DatabaseService({ ...readServerConfig({}), dataDir: state.dir })
    expect(database.db.prepare('SELECT ratings_source FROM libraries ORDER BY id').all()).toEqual([
      { ratings_source: 'metacritic' },
      { ratings_source: 'imdb' },
    ])
    database.onModuleDestroy()
  })

  it('gives a picture chosen for a title to each library holding it, and keeps none for the title', () => {
    const before = new Sqlite(join(state.dir, 'raven.db'))
    MIGRATIONS.slice(0, 36).forEach((sql) => before.exec(sql))
    before.pragma('user_version = 36')
    before.exec(
      `INSERT INTO libraries (id, name, created_at) VALUES (1, '4K Movies', '2026-01-01'), (2, 'Movies', '2026-01-01'), (3, 'Other', '2026-01-01');
       INSERT INTO items (id, type, tmdb_id, title, sort_title, fetched_at) VALUES (1, 'show', '9', 'Andor', 'Andor', '2026-01-01');
       INSERT INTO items (id, type, tmdb_id, title, sort_title, fetched_at, parent_id, number) VALUES (2, 'season', '9:1', 'Season 1', 'Season 1', '2026-01-01', 1, 1);
       INSERT INTO items (id, type, tmdb_id, title, sort_title, fetched_at, parent_id, number) VALUES (3, 'episode', '9:1:1', 'One', 'One', '2026-01-01', 2, 1);
       INSERT INTO media (id, library_id, path, file_name, folder, title, container, size, mtime_ms, added_at)
       VALUES (1, 1, '/a/one.mkv', 'one.mkv', '/a', 'one', 'mkv', 1, 1, '2026-01-01'),
              (2, 2, '/b/one.mkv', 'one.mkv', '/b', 'one', 'mkv', 1, 1, '2026-01-01');
       INSERT INTO media_items (media_id, item_id) VALUES (1, 3), (2, 3);
       INSERT INTO item_images (item_id, kind, source, ref) VALUES (1, 'poster', 'chosen', '/picked.jpg'), (1, 'poster', 'tmdb', '/own.jpg');`,
    )
    before.close()

    const database = new DatabaseService({ ...readServerConfig({}), dataDir: state.dir })
    expect(
      database.db
        .prepare(
          'SELECT library_id, item_id, kind, ref FROM library_item_images ORDER BY library_id',
        )
        .all(),
    ).toEqual([
      { library_id: 1, item_id: 1, kind: 'poster', ref: '/picked.jpg' },
      { library_id: 2, item_id: 1, kind: 'poster', ref: '/picked.jpg' },
    ])
    expect(database.db.prepare('SELECT source FROM item_images').all()).toEqual([
      { source: 'tmdb' },
    ])
    database.onModuleDestroy()
  })

  it('waits a version-45 database’s tracks for the loudness scan, naming the gains their tags gave', () => {
    const before = new Sqlite(join(state.dir, 'raven.db'))
    MIGRATIONS.slice(0, 45).forEach((sql) => before.exec(sql))
    before.pragma('user_version = 45')
    before.exec(
      `INSERT INTO libraries (id, name, created_at, kind) VALUES (1, 'Music', '2026-01-01', 'music');
       INSERT INTO media (id, library_id, path, file_name, folder, title, container, size, mtime_ms, added_at)
       VALUES (1, 1, '/m/a.flac', 'a.flac', '/m', 'a', 'flac', 1, 1, '2026-01-01'),
              (2, 1, '/m/b.flac', 'b.flac', '/m', 'b', 'flac', 1, 1, '2026-01-01');
       INSERT INTO albums (id, library_id, album_key, title, sort_title, replaygain_gain, added_at)
       VALUES (1, 1, 'a', 'A', 'A', -7.5, '2026-01-01'), (2, 1, 'b', 'B', 'B', NULL, '2026-01-01');
       INSERT INTO tracks (media_id, album_id, title, replaygain_gain) VALUES (1, 1, 'a', -6.5), (2, 2, 'b', NULL);`,
    )
    before.close()

    const database = new DatabaseService({ ...readServerConfig({}), dataDir: state.dir })
    expect(database.db.pragma('user_version', { simple: true })).toBe(MIGRATIONS.length)
    expect(
      database.db
        .prepare(
          'SELECT loudness_state, loudness_version, replaygain_source FROM tracks ORDER BY media_id',
        )
        .all(),
    ).toEqual([
      {
        loudness_state: LOUDNESS_STATES.pending,
        loudness_version: 0,
        replaygain_source: REPLAYGAIN_SOURCES.tags,
      },
      { loudness_state: LOUDNESS_STATES.pending, loudness_version: 0, replaygain_source: null },
    ])
    expect(database.db.prepare('SELECT replaygain_source FROM albums ORDER BY id').all()).toEqual([
      { replaygain_source: REPLAYGAIN_SOURCES.tags },
      { replaygain_source: null },
    ])
    database.onModuleDestroy()
  })

  it('gives a version-46 database an empty similar artists cache, lowercase artist ids and an index of when albums came', () => {
    const before = new Sqlite(join(state.dir, 'raven.db'))
    MIGRATIONS.slice(0, 46).forEach((sql) => before.exec(sql))
    before.pragma('user_version = 46')
    before.exec(
      `INSERT INTO artists (id, name, sort_name, name_key, mbid)
       VALUES (1, 'Band', 'Band', 'band', NULL),
              (2, 'Muse', 'Muse', 'muse', '9C9F1380-2516-4FC9-A3E6-F9F61941D090');`,
    )
    before.close()

    const database = new DatabaseService({ ...readServerConfig({}), dataDir: state.dir })
    expect(database.db.pragma('user_version', { simple: true })).toBe(MIGRATIONS.length)
    database.db
      .prepare(
        `INSERT INTO similar_artists (artist_id, similar_id, score, fetched_at)
         VALUES (1, '9c9f1380-2516-4fc9-a3e6-f9f61941d090', 10, '2026-10-31')`,
      )
      .run()
    database.db.prepare('DELETE FROM artists WHERE id = 1').run()
    expect(database.db.prepare('SELECT * FROM similar_artists').all()).toEqual([])
    expect(database.db.prepare('SELECT mbid FROM artists WHERE id = 2').get()).toEqual({
      mbid: '9c9f1380-2516-4fc9-a3e6-f9f61941d090',
    })
    expect(
      database.db
        .prepare("SELECT name FROM sqlite_master WHERE type = 'index' AND name = 'albums_added'")
        .all(),
    ).toEqual([{ name: 'albums_added' }])
    database.onModuleDestroy()
  })

  it('gives a version-47 database empty scrobbling tables, whose waiting listens go with their file', () => {
    const before = new Sqlite(join(state.dir, 'raven.db'))
    MIGRATIONS.slice(0, 47).forEach((sql) => before.exec(sql))
    before.pragma('user_version = 47')
    before.exec(
      `INSERT INTO libraries (id, name, created_at, kind) VALUES (1, 'Music', '2026-01-01', 'music');
       INSERT INTO media (id, library_id, path, file_name, folder, title, container, size, mtime_ms, added_at)
       VALUES (1, 1, '/m/a.flac', 'a.flac', '/m', 'a', 'flac', 1, 1, '2026-01-01');`,
    )
    before.close()

    const database = new DatabaseService({ ...readServerConfig({}), dataDir: state.dir })
    expect(database.db.pragma('user_version', { simple: true })).toBe(MIGRATIONS.length)
    database.db.exec(
      `INSERT INTO scrobble_links (account_id, service, username, secret_cipher, created_at)
       VALUES ('local', 'listenBrainz', 'rj', 'iv.tag.cipher', '2026-10-31');
       INSERT INTO scrobble_queue (account_id, service, id, media_id, listened_at, attempts, next_at)
       VALUES ('local', 'listenBrainz', 1, 1, 1793000000, 0, 0);
       DELETE FROM media WHERE id = 1;`,
    )
    expect(database.db.prepare('SELECT * FROM scrobble_queue').all()).toEqual([])
    expect(database.db.prepare('SELECT username FROM scrobble_links').all()).toEqual([
      { username: 'rj' },
    ])
    database.onModuleDestroy()
  })

  it('queues cached anime movie dates for refresh once, preserving matches and viewing data', () => {
    const before = new Sqlite(join(state.dir, 'raven.db'))
    MIGRATIONS.slice(0, 50).forEach((sql) => before.exec(sql))
    before.pragma('user_version = 50')
    before.exec(`
      INSERT INTO libraries (id, name, created_at, kind)
      VALUES (1, 'Anime', '2026-01-01', 'animeMovies'),
             (2, 'Movies', '2026-01-01', 'movies');
      INSERT INTO media (id, library_id, path, file_name, folder, title, container, size, mtime_ms, added_at)
      VALUES (1, 1, '/anime/Akira.mkv', 'Akira.mkv', '/anime', 'Akira', 'mkv', 1, 1, '2026-01-01'),
             (2, 2, '/movies/Heat.mkv', 'Heat.mkv', '/movies', 'Heat', 'mkv', 1, 1, '2026-01-01');
      INSERT INTO items (id, type, tmdb_id, title, sort_title, year, released, fetched_at)
      VALUES (1, 'movie', '149', 'Akira', 'Akira', 1988, '2026-09-04', '2026-11-01'),
             (2, 'movie', '949', 'Heat', 'Heat', 1995, '1995-12-15', '2026-11-01'),
             (3, 'movie', 'local:film', 'Local', 'Local', 2024, '2024-01-01', '2026-11-01'),
             (4, 'show', '1', 'Show', 'Show', 2024, '2024-01-01', '2026-11-01');
      INSERT INTO media_items (media_id, item_id) VALUES (1, 1), (2, 2), (1, 3), (1, 4);
      INSERT INTO item_overrides (item_id, title) VALUES (1, 'My Akira');
      INSERT INTO favourites (account_id, media_id, added_at) VALUES ('local', 1, '2026-11-01');
    `)
    before.close()

    const config = { ...readServerConfig({}), dataDir: state.dir }
    const database = new DatabaseService(config)
    expect(database.db.prepare('SELECT id, fetched_at FROM items ORDER BY id').all()).toEqual([
      { id: 1, fetched_at: '1970-01-01T00:00:00.000Z' },
      { id: 2, fetched_at: '2026-11-01' },
      { id: 3, fetched_at: '2026-11-01' },
      { id: 4, fetched_at: '2026-11-01' },
    ])
    expect(
      database.db.prepare('SELECT title, released FROM shown_items WHERE id = 1').get(),
    ).toEqual({
      title: 'My Akira',
      released: '2026-09-04',
    })
    expect(database.db.prepare('SELECT COUNT(*) AS count FROM media_items').get()).toEqual({
      count: 4,
    })
    expect(database.db.prepare('SELECT media_id FROM favourites').all()).toEqual([{ media_id: 1 }])
    database.db.exec(
      "UPDATE items SET released = '1988-07-16', fetched_at = '2026-11-02' WHERE id = 1",
    )
    database.onModuleDestroy()

    const reopened = new DatabaseService(config)
    expect(
      reopened.db.prepare('SELECT released, fetched_at FROM items WHERE id = 1').get(),
    ).toEqual({
      released: '1988-07-16',
      fetched_at: '2026-11-02',
    })
    reopened.onModuleDestroy()
  })

  it("keeps a version-48 database's playlists to their owners until one is shared", () => {
    const before = new Sqlite(join(state.dir, 'raven.db'))
    MIGRATIONS.slice(0, 48).forEach((sql) => before.exec(sql))
    before.pragma('user_version = 48')
    before.exec(
      `INSERT INTO playlists (id, account_id, name, created_at, updated_at)
       VALUES (1, 'local', 'Road trip', '2026-10-01', '2026-10-01');`,
    )
    before.close()

    const database = new DatabaseService({ ...readServerConfig({}), dataDir: state.dir })
    expect(database.db.pragma('user_version', { simple: true })).toBe(MIGRATIONS.length)
    expect(database.db.prepare('SELECT id, is_shared FROM playlists').all()).toEqual([
      { id: 1, is_shared: 0 },
    ])
    database.onModuleDestroy()
  })

  it('gives a version-70 database an empty table of split cards’ covers, which go with their title or library', () => {
    const before = new Sqlite(join(state.dir, 'raven.db'))
    MIGRATIONS.slice(0, 70).forEach((sql) => before.exec(sql))
    before.pragma('user_version = 70')
    before.exec(
      `INSERT INTO libraries (id, name, created_at, kind) VALUES (1, 'Films', '2026-01-01', 'movies');
       INSERT INTO items (id, type, tmdb_id, title, sort_title, fetched_at)
       VALUES (1, 'movie', '501', 'Doctor Sleep', 'Doctor Sleep', '2026-01-01');
       INSERT INTO library_item_images (library_id, item_id, kind, ref) VALUES (1, 1, 'poster', '/picked.jpg');`,
    )
    before.close()

    const database = new DatabaseService({ ...readServerConfig({}), dataDir: state.dir })
    database.db.pragma('foreign_keys = ON')
    const covers = () => database.db.prepare('SELECT card, source, ref FROM card_images').all()
    expect(covers()).toEqual([])
    // What the release before reads is as it was.
    expect(database.db.prepare('SELECT ref FROM library_item_images').all()).toEqual([
      { ref: '/picked.jpg' },
    ])
    database.db
      .prepare(
        `INSERT INTO card_images (item_id, library_id, card, kind, source, ref)
         VALUES (1, 1, 'cut:Director''s Cut', 'poster', 'chosen', '/cut.jpg')`,
      )
      .run()
    expect(covers()).toEqual([
      { card: "cut:Director's Cut", source: CARD_IMAGE_SOURCES.chosen, ref: '/cut.jpg' },
    ])
    database.db.prepare('DELETE FROM items WHERE id = 1').run()
    expect(covers()).toEqual([])
    database.onModuleDestroy()
  })

  it('dates again the videos a version-76 database added in bulk, and no other', () => {
    const FIRST_SCAN = '2026-10-11T22:25:12.245Z'
    const SECOND_SCAN = '2026-12-22T01:07:41.000Z'
    const LATER = '2026-12-23T09:10:00.000Z'
    const before = new Sqlite(join(state.dir, 'raven.db'))
    MIGRATIONS.slice(0, 76).forEach((sql) => before.exec(sql))
    before.pragma('user_version = 76')
    before.exec(
      `INSERT INTO libraries (id, name, created_at, kind)
       VALUES (1, 'Films', '2026-10-01', 'movies'), (2, 'Music', '2026-10-01', 'music');`,
    )
    const add = before.prepare(
      `INSERT INTO media (library_id, path, file_name, folder, title, container, size, mtime_ms, added_at, changed_at)
       VALUES (@library, @name, @name, '', @name, 'mkv', 1, @mtime, @added, @changed)`,
    )
    type Row = { library: number; name: string; mtime: string; added: string; changed?: string }
    const insert = ({ mtime, added, changed = added, ...row }: Row) =>
      add.run({ ...row, mtime: Date.parse(mtime), added, changed })
    const OLD = '2020-05-01T00:00:00.000Z'
    insert({ library: 1, name: 'Alien', mtime: OLD, added: FIRST_SCAN })
    // Fifty at once: the scan after a share dropped.
    Array.from({ length: 47 }, (_, at) =>
      insert({ library: 1, name: `Zodiac ${at}`, mtime: OLD, added: SECOND_SCAN }),
    )
    insert({ library: 1, name: 'Ran', mtime: '2026-12-01T10:00:00.250Z', added: SECOND_SCAN })
    insert({ library: 1, name: 'Up', mtime: '2027-01-01T00:00:00.000Z', added: SECOND_SCAN })
    insert({ library: 1, name: 'Tar', mtime: OLD, added: SECOND_SCAN, changed: LATER })
    // One on its own, and a run of albums, came when they say.
    insert({ library: 1, name: 'Hope', mtime: OLD, added: LATER })
    insert({ library: 2, name: 'Song', mtime: OLD, added: FIRST_SCAN })
    Array.from({ length: 50 }, (_, at) =>
      insert({ library: 2, name: `Track ${at}`, mtime: OLD, added: SECOND_SCAN }),
    )
    before.close()

    const database = new DatabaseService({ ...readServerConfig({}), dataDir: state.dir })
    const datesOf = (name: string) =>
      database.db.prepare('SELECT added_at, changed_at FROM media WHERE file_name = ?').get(name)
    expect(datesOf('Zodiac 0')).toEqual({ added_at: FIRST_SCAN, changed_at: FIRST_SCAN })
    expect(datesOf('Ran')).toEqual({
      added_at: '2026-12-01T10:00:00.250Z',
      changed_at: '2026-12-01T10:00:00.250Z',
    })
    expect(datesOf('Up')).toEqual({ added_at: SECOND_SCAN, changed_at: SECOND_SCAN })
    expect(datesOf('Tar')).toEqual({ added_at: FIRST_SCAN, changed_at: LATER })
    expect(datesOf('Hope')).toEqual({ added_at: LATER, changed_at: LATER })
    expect(datesOf('Track 0')).toEqual({ added_at: SECOND_SCAN, changed_at: SECOND_SCAN })
    database.onModuleDestroy()
  })

  it('says every album of a version-71 database came by its cover from its files, and remembers no archive sizes', () => {
    const before = new Sqlite(join(state.dir, 'raven.db'))
    MIGRATIONS.slice(0, 71).forEach((sql) => before.exec(sql))
    before.pragma('user_version = 71')
    before.exec(
      `INSERT INTO libraries (id, name, created_at, kind) VALUES (1, 'Music', '2026-01-01', 'music');
       INSERT INTO albums (id, library_id, album_key, title, sort_title, cover_source, cover_ref, added_at)
       VALUES (1, 1, 'blur', 'Blur', 'Blur', 'file', '/music/Blur/cover.jpg', '2026-01-01');`,
    )
    before.close()

    const database = new DatabaseService({ ...readServerConfig({}), dataDir: state.dir })
    expect(database.db.pragma('user_version', { simple: true })).toBe(MIGRATIONS.length)
    expect(
      database.db.prepare('SELECT cover_source, cover_ref, cover_pick FROM albums').all(),
    ).toEqual([
      {
        cover_source: COVER_SOURCES.file,
        cover_ref: '/music/Blur/cover.jpg',
        cover_pick: COVER_PICKS.auto,
      },
    ])
    const size = { release_mbid: 'release', image_id: '7', width: 1500, height: 1400 }
    database.db
      .prepare(
        'INSERT INTO cover_art_sizes (release_mbid, image_id, width, height) VALUES (@release_mbid, @image_id, @width, @height)',
      )
      .run(size)
    expect(database.db.prepare('SELECT * FROM cover_art_sizes').all()).toEqual([size])
    database.onModuleDestroy()
  })

  it("keeps a version-75 database's scores as they are, and lets the release before go on writing them", () => {
    const before = new Sqlite(join(state.dir, 'raven.db'))
    MIGRATIONS.slice(0, 75).forEach((sql) => before.exec(sql))
    before.pragma('user_version = 75')
    // The release before's own statement, which names no audience ratings.
    const upsert = `INSERT INTO upcoming_scores (type, tmdb_id, imdb_id, metacritic, checked_at)
       VALUES ('movie', '1', 'tt1', ?, '2026-11-02')
       ON CONFLICT (type, tmdb_id) DO UPDATE SET metacritic = excluded.metacritic`
    before.prepare(upsert).run(78)
    before.close()

    const database = new DatabaseService({ ...readServerConfig({}), dataDir: state.dir })
    const scores = () =>
      database.db.prepare('SELECT metacritic, audience_ratings FROM upcoming_scores').all()
    expect(scores()).toEqual([{ metacritic: 78, audience_ratings: null }])
    database.db.prepare(upsert).run(80)
    expect(scores()).toEqual([{ metacritic: 80, audience_ratings: null }])
    database.onModuleDestroy()
  })
})
