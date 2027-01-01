import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { NestFastifyApplication } from '@nestjs/platform-fastify'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createApp } from '@/app'
import { MetadataRepository } from '@/metadata/metadataRepository'
import { MetadataService } from '@/metadata/metadataService'
import { ScannerService } from '@/scanner/scannerService'
import { NOT_WATCHING, adminCookie, cookieSet, cookies, testConfig } from '@/test/app'
import { encodeClip } from '@/test/clips'
import { fakeTmdb } from '@/test/fakeTmdb'
import { apiFor } from '@/test/server'
import { ThumbnailService } from '@/thumbnails/thumbnailService'

// A title only a locked library holds is on Raven for a person's page only once the PIN opens it.
describe("a person's filmography beside a locked library", () => {
  const tmdb = fakeTmdb({ movies: [{ id: 603, title: 'The Matrix', released: '1999-03-31' }] })
  const state: {
    root: string
    admin: string
    pin: string
    matrix: number
    keanu: number
    app: NestFastifyApplication | null
  } = { root: '', admin: '', pin: '', matrix: 0, keanu: 0, app: null }
  const app = (): NestFastifyApplication => {
    if (!state.app) throw new Error('app not started')
    return state.app
  }
  const at = (...parts: string[]) => join(state.root, 'media', ...parts)

  beforeAll(async () => {
    state.root = await mkdtemp(join(tmpdir(), 'raven-locked-people-'))
    await encodeClip({ path: at('Private', 'The Matrix (1999).mp4'), seconds: 1 })
    state.app = await createApp({
      config: {
        ...testConfig({ dataDir: join(state.root, 'data'), mediaDir: state.root }),
        libraryPin: '3001',
        tmdbApiToken: 'test-token',
      },
      quiet: true,
      watch: NOT_WATCHING,
      outboundFetch: tmdb.fetch,
    })
    await state.app.init()
    state.admin = await adminCookie(state.app)
    const library = await apiFor({ app: app(), cookie: state.admin }).createLibrary({
      name: 'Films',
      paths: [at('Private')],
      settings: { kind: 'movies', locked: true },
    })
    await app().get(ScannerService).whenIdle(library.id)
    await app().get(MetadataService).whenIdle()
    await app().get(ThumbnailService).whenIdle()
    const metadata = app().get(MetadataRepository)
    state.matrix = metadata.find({ type: 'movie', tmdbId: '603' })?.id ?? 0
    state.keanu =
      metadata.credits(state.matrix).find((credit) => credit.name === 'Keanu Reeves')?.personId ?? 0
    state.pin = cookieSet(
      await app().inject({ method: 'POST', url: '/api/lock/unlock', payload: { pin: '3001' } }),
    )
  })

  afterAll(async () => {
    await state.app?.close()
    await rm(state.root, { recursive: true, force: true, maxRetries: 5 })
  })

  it('finds them by name only for a browser the PIN opened the library for', async () => {
    const found = async (...cookie: string[]) =>
      (await apiFor({ app: app(), cookie: cookies(...cookie) }).searchPeople('keanu')).map(
        ({ name, work }) => ({
          name,
          titles: work.flatMap(({ items }) => items.map(({ title }) => title)),
        }),
      )
    expect(await found(state.admin)).toEqual([])
    expect(await found(state.admin, state.pin)).toEqual([
      { name: 'Keanu Reeves', titles: ['The Matrix'] },
    ])
    expect(await found(state.pin)).toEqual([])
  })

  it('asks TMDB only for a browser that finds them in Raven, and names the item only for one the PIN opened the library for', async () => {
    const pageFor = async (...cookie: string[]) => {
      const person = await apiFor({ app: app(), cookie: cookies(...cookie) }).getPerson(state.keanu)
      return {
        state: person.filmography.state,
        matrix:
          person.filmography.state === 'ready'
            ? (person.filmography.entries.find((entry) => entry.tmdbId === '603')?.item ?? null)
            : null,
        credits: person.credits.map((credit) => credit.item.id),
      }
    }
    // Keanu's one title is out of this browser's sight, so TMDB is not asked about him.
    expect(await pageFor(state.admin)).toEqual({ state: 'unavailable', matrix: null, credits: [] })
    expect(tmdb.state.personCalls).toBe(0)

    expect(await pageFor(state.admin, state.pin)).toEqual({
      state: 'ready',
      matrix: expect.objectContaining({ id: state.matrix, title: 'The Matrix' }),
      credits: [state.matrix],
    })
    expect(tmdb.state.personCalls).toBe(1)
    expect(await pageFor(state.admin)).toEqual({ state: 'ready', matrix: null, credits: [] })
    // While the admin lock holds, the PIN opens nothing.
    expect(await pageFor(state.pin)).toEqual({ state: 'ready', matrix: null, credits: [] })
  })
})
