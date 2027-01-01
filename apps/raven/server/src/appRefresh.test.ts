import { copyFile, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { NestFastifyApplication } from '@nestjs/platform-fastify'
import type { ApiClient } from '@raven/core'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { createApp } from '@/app'
import type { ServerConfig } from '@/config'
import { DatabaseService } from '@/db/database'
import { MetadataService } from '@/metadata/metadataService'
import { ScoreSweep } from '@/metadata/scoreSweep'
import type { OutboundFetch } from '@/outboundFetch'
import { ScannerService } from '@/scanner/scannerService'
import { StartupWork } from '@/startupWork'
import { adminCookie, holdOpen, NOT_WATCHING, testConfig } from '@/test/app'
import { encodeClip } from '@/test/clips'
import { type FakeMovie, fakeTmdb } from '@/test/fakeTmdb'
import { apiFor } from '@/test/server'
import { ThumbnailService } from '@/thumbnails/thumbnailService'

const HEAT: FakeMovie = { id: 949, title: 'Heat', released: '1995-12-15', imdbId: 'tt0113277' }

const MOVIES: FakeMovie[] = [
  HEAT,
  { id: 1538, title: 'Collateral', released: '2004-08-05', imdbId: 'tt0369339' },
  { id: 8195, title: 'Ronin', released: '1998-09-25', imdbId: 'tt0122690' },
]

const MDBLIST = {
  'movie:949': { letterboxd: 87 },
  'movie:1538': { letterboxd: 86 },
  'movie:8195': { letterboxd: 68 },
}

type RefreshServerProps = {
  prefix: string
  files: string[]
  fetch: OutboundFetch
  config?: Partial<ServerConfig>
}

/**
 * A server with MDBList's key over a movies library of `files`, matched by a
 * fake TMDB and MDBList, as a browser with the admin lock off sees it, so
 * the library can be added, refreshed and deleted.
 */
const refreshServer = ({ prefix, files, fetch, config = {} }: RefreshServerProps) => {
  const state: {
    root: string
    media: string
    data: string
    admin: string
    libraryId: number
    app: NestFastifyApplication | null
  } = { root: '', media: '', data: '', admin: '', libraryId: 0, app: null }
  const app = (): NestFastifyApplication => {
    if (!state.app) throw new Error('app not started')
    return state.app
  }
  const api = (): ApiClient => apiFor({ app: app(), cookie: state.admin })
  const start = async (): Promise<void> => {
    state.app = await createApp({
      config: {
        ...testConfig({ dataDir: state.data, mediaDir: state.root }),
        tmdbApiToken: 'test-token',
        mdblistApiKey: 'mdblist-key',
        ...config,
      },
      quiet: true,
      outboundFetch: fetch,
      watch: NOT_WATCHING,
    })
    await state.app.init()
    state.admin = await adminCookie(state.app)
  }
  const settle = async (): Promise<void> => {
    await app().get(ScannerService).whenIdle(state.libraryId)
    await app().get(MetadataService).whenIdle()
    await app().get(ScoreSweep).whenIdle()
    await app().get(ThumbnailService).whenIdle()
  }
  return {
    state,
    app,
    api,
    settle,
    at: (...parts: string[]): string => join(state.media, ...parts),
    open: async (): Promise<void> => {
      state.root = await mkdtemp(join(tmpdir(), prefix))
      state.media = join(state.root, 'media')
      state.data = join(state.root, 'data')
      await Promise.all(
        files.map((name) => encodeClip({ path: join(state.media, name), seconds: 1 })),
      )
      await start()
      const created = await api().createLibrary({
        name: 'Films',
        paths: [state.media],
        settings: { kind: 'movies' },
      })
      state.libraryId = created.id
      await settle()
    },
    restart: async (): Promise<void> => {
      await settle()
      await state.app?.close()
      await start()
    },
    close: async (): Promise<void> => {
      await settle()
      await state.app?.close()
      await rm(state.root, { recursive: true, force: true, maxRetries: 5 })
    },
    // Each score a movie has, by source.
    scoresOf: (tmdbId: string): Record<string, number> =>
      Object.fromEntries(
        app()
          .get(DatabaseService)
          .db.prepare<[string], { source: string; value: number }>(
            `SELECT r.source, r.value FROM ratings r JOIN items i ON i.id = r.item_id
              WHERE i.type = 'movie' AND i.tmdb_id = ? ORDER BY r.source`,
          )
          .all(tmdbId)
          .map((row) => [row.source, row.value]),
      ),
    requests: (): number =>
      app()
        .get(DatabaseService)
        .db.prepare<[], { requests: number }>('SELECT COUNT(*) AS requests FROM score_requests')
        .get()?.requests ?? 0,
    /**
     * Makes every movie unrated again: no IMDb, Letterboxd or Metacritic score, and no
     * score source having been asked, as a title just added is before its ratings come.
     */
    forgetRatings: (): void => {
      const { db } = app().get(DatabaseService)
      db.prepare(
        "UPDATE items SET mdblist_fetched_at = NULL, omdb_fetched_at = NULL WHERE type = 'movie'",
      ).run()
      db.prepare(
        `DELETE FROM ratings WHERE source <> 'tmdb'
           AND item_id IN (SELECT id FROM items WHERE type = 'movie')`,
      ).run()
    },
    // The movies the server's one library holds, which Update ratings asks for once they are unrated.
    titles: (): number =>
      app()
        .get(DatabaseService)
        .db.prepare<[], { titles: number }>(
          "SELECT COUNT(*) AS titles FROM items WHERE type = 'movie'",
        )
        .get()?.titles ?? 0,
  }
}

describe('upgrading cached anime release dates', () => {
  const tmdb = fakeTmdb({
    movies: [
      { id: 149, title: 'Akira', released: '1988-07-16' },
      { id: 121, title: 'New Anime', released: '2025-09-19' },
    ],
  })
  const server = refreshServer({
    prefix: 'raven-release-repair-',
    files: ['Akira (1988).mp4', 'New Anime (2025).mp4'],
    fetch: tmdb.fetch,
  })
  const settledBoot = async (): Promise<void> => {
    await server.app().get(StartupWork).whenDone()
    await server.settle()
  }
  const stored = () =>
    server
      .app()
      .get(DatabaseService)
      .db.prepare("SELECT released, fetched_at FROM items WHERE type = 'movie' AND tmdb_id = '149'")
      .get()

  beforeAll(server.open)
  afterAll(async () => {
    tmdb.state.down = false
    await server.close()
  })

  it('repairs old re-release dates on boot and retries after a provider outage', async () => {
    await settledBoot()
    const { db } = server.app().get(DatabaseService)
    db.prepare("UPDATE libraries SET kind = 'animeMovies' WHERE id = ?").run(server.state.libraryId)
    db.exec(
      "UPDATE items SET released = '2026-09-04', fetched_at = '2026-11-01' WHERE tmdb_id = '149'",
    )
    // The running server's own watch over its tables, which no column can be dropped under.
    db.prepare<[], string>("SELECT name FROM temp.sqlite_schema WHERE type = 'trigger'")
      .pluck()
      .all()
      .forEach((name) => db.exec(`DROP TRIGGER temp."${name}"`))
    // Rewinding runs every later migration again; undo the ones a second run would refuse.
    db.exec('DROP INDEX media_library_dolby_vision')
    db.exec('ALTER TABLE media DROP COLUMN dolby_vision_only')
    db.exec('DROP TABLE play_history')
    db.exec('DROP TABLE notifications')
    db.exec('DROP TABLE download_requests')
    db.exec('ALTER TABLE media DROP COLUMN dolby_vision_profile')
    db.exec('ALTER TABLE artists DROP COLUMN background')
    db.exec('DROP TABLE album_diagnoses')
    db.exec('ALTER TABLE bug_reports DROP COLUMN archived_at')
    db.exec('ALTER TABLE bug_reports DROP COLUMN deleted_at')
    db.exec('DROP TABLE hero_curation')
    db.exec('CREATE TABLE hero_picks (item_id INTEGER PRIMARY KEY, picked_at TEXT NOT NULL)')
    db.exec('DROP TABLE upcoming_scores')
    db.exec('ALTER TABLE binge_shows DROP COLUMN finished_at')
    db.exec('DROP TABLE user_ratings')
    db.exec('DROP TABLE card_images')
    db.exec('ALTER TABLE albums DROP COLUMN cover_pick')
    db.exec('DROP TABLE cover_art_sizes')
    db.exec('DROP INDEX media_library_files')
    db.exec('DROP INDEX media_library_dates')
    db.exec('DROP INDEX item_images_source_ref')
    db.exec('DROP INDEX people_photo')
    db.exec('DROP INDEX items_lineage')
    db.exec('DROP INDEX media_library_listed')
    db.exec('DROP TABLE item_studios')
    db.exec('DROP TABLE request_carts')
    db.exec('DROP TABLE request_limits')
    db.exec('ALTER TABLE items DROP COLUMN studios_checked')
    db.pragma('user_version = 50')
    tmdb.state.down = true
    await server.restart()
    await settledBoot()
    expect(stored()).toEqual({ released: '2026-09-04', fetched_at: '1970-01-01T00:00:00.000Z' })

    tmdb.state.down = false
    await server.restart()
    await settledBoot()
    expect(stored()).toEqual({ released: '1988-07-16', fetched_at: expect.any(String) })
    expect(stored()).not.toMatchObject({ fetched_at: '1970-01-01T00:00:00.000Z' })
    const shelf = (await server.api().getHome()).shelves.find(
      (entry) => entry.libraryId === server.state.libraryId,
    )
    expect(shelf?.type).toBe('media')
    expect(
      shelf?.type === 'media' && shelf.media.map((media) => media.item?.title ?? null),
    ).toEqual(['New Anime', 'Akira'])
  })
})

describe('a library Update ratings and Quick scan', () => {
  const tmdb = fakeTmdb({ movies: MOVIES, mdblist: MDBLIST })
  const holding: { mdblist: ReturnType<typeof holdOpen> | null; isMdblistDown: boolean } = {
    mdblist: null,
    isMdblistDown: false,
  }
  // MDBList's answers wait while they are held, so a Refresh stays under way, and fail while it is down.
  const fetch: OutboundFetch = async ({ url, init }) => {
    const isMdblist = new URL(url).host === 'api.mdblist.com'
    if (isMdblist && holding.isMdblistDown) throw new TypeError('fetch failed')
    const held = holding.mdblist
    if (held && isMdblist) {
      held.gate.reach()
      await held.opened
    }
    return tmdb.fetch({ url, init })
  }
  const server = refreshServer({
    prefix: 'raven-refresh-',
    files: ['Heat (1995).mp4', 'Collateral (2004).mp4'],
    fetch,
  })
  // Holds MDBList's answers until the returned function lets them go.
  const holdMdblist = () => {
    const held = holdOpen()
    holding.mdblist = held
    return {
      reached: held.reached,
      letGo: () => {
        holding.mdblist = null
        held.gate.open()
      },
    }
  }
  const library = () => server.api().getLibrary(server.state.libraryId)
  const updateRatings = () => server.api().updateLibraryRatings(server.state.libraryId)

  beforeAll(server.open)

  afterEach(() => {
    holding.isMdblistDown = false
  })

  afterAll(async () => {
    holding.mdblist?.gate.open()
    await server.close()
  })

  it('fetches the ratings of the titles that have none, and leaves the others alone', async () => {
    expect((await library()).ratingsRefresh).toEqual({ state: 'idle', finishedAt: null })
    expect(server.scoresOf('949')).toEqual({ letterboxd: 8.7, tmdb: 8.2 })
    // Rated titles are left as they are: a changed answer is not asked for.
    tmdb.state.mdblist = { ...tmdb.state.mdblist, 'movie:949': { letterboxd: 90 } }
    const nothing = await updateRatings()
    expect(nothing.ratingsRefresh).toEqual({ state: 'idle', finishedAt: expect.any(String) })
    expect(server.requests()).toBe(0)
    expect(server.scoresOf('949')).toEqual({ letterboxd: 8.7, tmdb: 8.2 })

    server.forgetRatings()
    expect(server.scoresOf('949')).toEqual({ tmdb: 8.2 })
    const titles = server.titles()

    const updating = await updateRatings()
    expect(updating.ratingsRefresh).toEqual({
      state: 'running',
      done: 0,
      total: titles,
      startedAt: expect.any(String),
    })

    await server.settle()
    expect((await library()).ratingsRefresh).toEqual({
      state: 'idle',
      finishedAt: expect.any(String),
    })
    expect(server.scoresOf('949')).toEqual({ letterboxd: 9, tmdb: 8.2 })
  })

  it('takes in a new file with a quick scan, and fetches the ratings that go with it', async () => {
    await copyFile(server.at('Heat (1995).mp4'), server.at('Ronin (1998).mp4'))

    const started = await server.api().quickScanLibrary(server.state.libraryId)
    expect(started.scan).toMatchObject({ kind: 'quick' })
    expect(started.scan.state).not.toBe('idle')

    await server.settle()
    const after = await library()
    expect(after.scan.state).toBe('idle')
    expect(after.scan.quickScannedAt).toEqual(expect.any(String))
    expect(after.ratingsRefresh.state).toBe('idle')
    const media = await server.api().listMedia({ libraryId: server.state.libraryId })
    expect(media.map((item) => item.item?.title ?? null).toSorted()).toEqual([
      'Collateral',
      'Heat',
      'Ronin',
    ])
    expect(server.scoresOf('8195')).toEqual({ letterboxd: 6.8, tmdb: 8.2 })
  })

  it('keeps its count when pressed again while it runs', async () => {
    server.forgetRatings()
    const mdblist = holdMdblist()
    const first = await updateRatings()
    await mdblist.reached

    const second = await updateRatings()

    expect(first.ratingsRefresh).toMatchObject({
      state: 'running',
      done: 0,
      total: server.titles(),
    })
    expect(second.ratingsRefresh).toEqual(first.ratingsRefresh)
    mdblist.letGo()
    await server.settle()
    expect((await library()).ratingsRefresh.state).toBe('idle')
  })

  it('waits for MDBList while it is down, saying when it asks again', async () => {
    server.forgetRatings()
    holding.isMdblistDown = true

    const titles = server.titles()

    const refreshed = await updateRatings()
    expect(refreshed.ratingsRefresh).toMatchObject({ state: 'running', done: 0, total: titles })
    await server.settle()

    const { ratingsRefresh } = await library()
    if (ratingsRefresh.state !== 'waiting')
      throw new Error(`Update ratings is ${ratingsRefresh.state}`)
    expect(ratingsRefresh).toMatchObject({ done: 0, total: titles, reason: 'unavailable' })
    const wait = Date.parse(ratingsRefresh.resumesAt) - Date.now()
    expect(wait).toBeGreaterThan(14 * 60_000)
    expect(wait).toBeLessThanOrEqual(15 * 60_000)
  })

  it('drops what it asked for with the library', async () => {
    // With MDBList down, the update waits on every title.
    server.forgetRatings()
    holding.isMdblistDown = true
    await updateRatings()
    expect(server.titles()).toBeGreaterThanOrEqual(2)
    expect(server.requests()).toBe(server.titles())

    await server.api().deleteLibrary(server.state.libraryId)

    expect(server.requests()).toBe(0)
  })
})

describe("Update ratings past MDBList's daily limit", () => {
  const tmdb = fakeTmdb({
    movies: MOVIES,
    mdblist: MDBLIST,
    omdb: {
      tt0113277: { imdb: '8.3/10' },
      tt0369339: { imdb: '7.5/10' },
      tt0122690: { imdb: '7.2/10' },
    },
  })
  const server = refreshServer({
    prefix: 'raven-refresh-limit-',
    files: ['Heat (1995).mp4', 'Collateral (2004).mp4', 'Ronin (1998).mp4'],
    fetch: tmdb.fetch,
    config: { mdblistDailyLimit: 2, omdbApiKey: 'omdb-key' },
  })
  const library = () => server.api().getLibrary(server.state.libraryId)
  // The day after the library was matched, so MDBList has its two calls again.
  const today = new Date()
  const NEXT_NOON = new Date(
    Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() + 1, 12),
  )
  const MIDNIGHT = new Date(
    Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() + 2, 0, 1),
  )
  beforeAll(server.open)

  afterEach(() => {
    vi.useRealTimers()
  })

  afterAll(server.close)

  it('does two titles a day, keeps its progress through a restart, and finishes the third after midnight UTC', async () => {
    vi.setSystemTime(NEXT_NOON)
    server.forgetRatings()
    const calls = { mdblist: tmdb.state.mdblistCalls, omdb: tmdb.state.omdbCalls }

    const refreshed = await server.api().updateLibraryRatings(server.state.libraryId)
    expect(refreshed.ratingsRefresh).toEqual({
      state: 'running',
      done: 0,
      total: 3,
      startedAt: NEXT_NOON.toISOString(),
    })

    // MDBList answers two titles, and OMDb the third without settling it.
    await server.settle()
    expect(tmdb.state.mdblistCalls - calls.mdblist).toBe(2)
    expect(tmdb.state.omdbCalls - calls.omdb).toBe(1)
    const waiting = (await library()).ratingsRefresh
    expect(waiting).toEqual({
      state: 'waiting',
      done: 2,
      total: 3,
      startedAt: NEXT_NOON.toISOString(),
      reason: 'budget',
      resumesAt: MIDNIGHT.toISOString(),
    })

    // A new client counts no calls yet today; MDBList's own answer says the day is spent.
    tmdb.state.mdblistSpent = true
    await server.restart()
    await server.settle()
    expect((await library()).ratingsRefresh).toEqual(waiting)

    tmdb.state.mdblistSpent = false
    const afterMidnight = new Date(MIDNIGHT.getTime() + 60_000)
    vi.setSystemTime(afterMidnight)
    server.app().get(ScoreSweep).kick()
    await server.settle()
    expect((await library()).ratingsRefresh).toEqual({
      state: 'idle',
      finishedAt: afterMidnight.toISOString(),
    })
  })
})
