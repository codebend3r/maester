import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { NestFastifyApplication } from '@nestjs/platform-fastify'
import {
  CREDIT_JOBS,
  ITEM_TYPES,
  RATING_KINDS,
  RATING_SOURCES,
  isPersonDetails,
  isUpcoming,
  isUpcomingDetails,
  ROUTES,
  isUpcomingPage,
  UPCOMING_PARAMS,
  UPCOMING_PATH,
  UPCOMING_SHELF_PATH,
  UPCOMING_SHELVES,
  UPCOMING_TITLE_PARAMS,
  UPCOMING_TITLE_PATH,
  type UpcomingShelf,
  fillPath,
} from '@raven/core'
import { afterEach, describe, expect, it } from 'vitest'
import { createApp } from '@/app'
import type { OutboundFetch } from '@/outboundFetch'
import { ROUTE_PARAMS } from '@/requestParts'
import { testConfig } from '@/test/app'
import { fakeTmdb } from '@/test/fakeTmdb'

// TMDB's discover, answering each call with one dated title named after the route asked.
const discover: OutboundFetch = async ({ url }) => {
  const { pathname, searchParams } = new URL(url)
  const isFirstPage = searchParams.get('page') === '1'
  return new Response(
    JSON.stringify({
      total_results: 1,
      results: isFirstPage
        ? [
            {
              id: 5,
              title: pathname,
              release_date: '2026-12-25',
              poster_path: '/soon.jpg',
              popularity: 4,
            },
          ]
        : [],
    }),
  )
}

// TMDB describing one movie still to come, with its cast and director, and Zendaya, the one person a page is opened for.
const described: OutboundFetch = async ({ url }) => {
  const { pathname } = new URL(url)
  if (pathname.startsWith('/3/person/')) {
    return new Response(JSON.stringify({ id: Number(pathname.split('/')[3]), name: 'Zendaya' }))
  }
  return new Response(
    JSON.stringify({
      id: 7,
      title: 'Dune: Part Three',
      release_date: '2026-12-18',
      credits: {
        cast: [
          { id: 31, name: 'Zendaya', character: 'Chani', profile_path: '/zendaya.jpg', order: 1 },
          { id: 30, name: 'Timothée Chalamet', character: 'Paul', order: 0 },
        ],
        crew: [{ id: 40, name: 'Denis Villeneuve', job: 'Director' }],
      },
    }),
  )
}

const down: OutboundFetch = async () => new Response('', { status: 500 })

// A movie out long ago and one still to come, as TMDB's discover lists them.
const OUT_AND_SOON = [
  {
    id: 5,
    title: 'Out Already',
    release_date: '2001-05-04',
    poster_path: '/out.jpg',
    popularity: 9,
    vote_average: 7.25,
    vote_count: 120,
  },
  {
    id: 6,
    title: 'Still To Come',
    release_date: '2999-12-25',
    poster_path: '/soon.jpg',
    popularity: 4,
    vote_average: 10,
    vote_count: 3,
  },
]

// The fake TMDB, which knows both movies' IMDb ids, and OMDb, which has a Metascore for each.
const scoring = fakeTmdb({
  movies: [
    { id: 5, title: 'Out Already', released: '2001-05-04', popularity: 9, imdbId: 'tt5' },
    { id: 6, title: 'Still To Come', released: '2999-12-25', popularity: 4, imdbId: 'tt6' },
  ],
  omdb: { tt5: { metacritic: '74/100', imdb: '7.1/10' }, tt6: { metacritic: '90/100' } },
})

// TMDB's discover answering every movie list with both movies, and every other call as the fake does.
const scored: OutboundFetch = async (call) => {
  const { pathname, searchParams } = new URL(call.url)
  if (!pathname.startsWith('/3/discover/')) return scoring.fetch(call)
  const isFirstMovies = pathname === '/3/discover/movie' && searchParams.get('page') === '1'
  const results = isFirstMovies && !searchParams.has('with_genres') ? OUT_AND_SOON : []
  return new Response(JSON.stringify({ total_results: results.length, results }))
}

const shelfUrl = (shelf: UpcomingShelf | string): string =>
  fillPath({ path: UPCOMING_SHELF_PATH, params: { [UPCOMING_PARAMS.shelf]: shelf } })

type StartProps = { token: string | null; fetch: OutboundFetch; omdbApiKey?: string }

describe('GET /api/upcoming', () => {
  const state: { root: string; app: NestFastifyApplication | null } = { root: '', app: null }

  const start = async ({
    token,
    fetch,
    omdbApiKey,
  }: StartProps): Promise<NestFastifyApplication> => {
    state.root = await mkdtemp(join(tmpdir(), 'raven-upcoming-'))
    const app = await createApp({
      config: {
        ...testConfig({ dataDir: join(state.root, 'data'), mediaDir: state.root }),
        tmdbApiToken: token,
        ...(omdbApiKey === undefined ? {} : { omdbApiKey }),
      },
      quiet: true,
      outboundFetch: fetch,
    })
    state.app = app
    await app.init()
    await app.getHttpAdapter().getInstance().ready()
    return app
  }

  afterEach(async () => {
    await state.app?.close()
    state.app = null
    await rm(state.root, { recursive: true, force: true })
  })

  it("answers with TMDB's three shelves", async () => {
    const app = await start({ token: 'test-token', fetch: discover })
    const response = await app.inject({ method: 'GET', url: UPCOMING_PATH })
    expect(response.statusCode).toBe(200)
    const body: unknown = response.json()
    if (!isUpcoming(body)) throw new Error(`Unexpected body: ${response.payload}`)
    expect(body.movies).toMatchObject([{ type: ITEM_TYPES.movie, title: '/3/discover/movie' }])
    expect(body.shows).toMatchObject([{ type: ITEM_TYPES.show, title: '/3/discover/tv' }])
    expect(body.documentaries.map((each) => each.type)).toEqual([ITEM_TYPES.movie, ITEM_TYPES.show])
  })

  it('gives a title that is out its scores from OMDb and TMDB, and asks nothing for one still to come', async () => {
    const app = await start({ token: 'test-token', fetch: scored, omdbApiKey: 'omdb-key' })
    const response = await app.inject({ method: 'GET', url: UPCOMING_PATH })
    const body: unknown = response.json()
    if (!isUpcoming(body)) throw new Error(`Unexpected body: ${response.payload}`)
    expect(body.movies.map(({ title, metacritic }) => ({ title, metacritic }))).toEqual([
      { title: 'Out Already', metacritic: 74 },
      { title: 'Still To Come', metacritic: null },
    ])
    expect(body.movies.map(({ ratings }) => ratings)).toEqual([
      [
        { source: RATING_SOURCES.metacritic, kind: RATING_KINDS.critic, value: 7.4, votes: null },
        { source: RATING_SOURCES.imdb, kind: RATING_KINDS.audience, value: 7.1, votes: null },
        { source: RATING_SOURCES.tmdb, kind: RATING_KINDS.audience, value: 7.25, votes: 120 },
      ],
      [],
    ])
    expect(scoring.state.calls.filter((url) => url.includes('i=tt6'))).toEqual([])
    const page: unknown = (
      await app.inject({ method: 'GET', url: shelfUrl(UPCOMING_SHELVES.movies) })
    ).json()
    if (!isUpcomingPage(page)) throw new Error('Unexpected page')
    expect(page.titles[0]?.metacritic).toBe(74)
    expect(scoring.state.omdbCalls).toBe(1)
  })

  it('answers a shelf a page at a time, the documentaries of both kinds merged', async () => {
    const app = await start({ token: 'test-token', fetch: discover })
    const response = await app.inject({
      method: 'GET',
      url: shelfUrl(UPCOMING_SHELVES.documentaries),
    })
    expect(response.statusCode).toBe(200)
    const body: unknown = response.json()
    if (!isUpcomingPage(body)) throw new Error(`Unexpected body: ${response.payload}`)
    expect(body.titles.map((each) => each.type)).toEqual([ITEM_TYPES.movie, ITEM_TYPES.show])
    expect(body.next).toBeNull()
  })

  it('answers 404 for a shelf there is not, and 400 for a cursor that is none', async () => {
    const app = await start({ token: 'test-token', fetch: discover })
    expect((await app.inject({ method: 'GET', url: shelfUrl('trailers') })).statusCode).toBe(404)
    const bad = await app.inject({
      method: 'GET',
      url: `${shelfUrl(UPCOMING_SHELVES.movies)}?${UPCOMING_PARAMS.after}=soon`,
    })
    expect(bad.statusCode).toBe(400)
  })

  it('answers 503 for a shelf with no TMDB token', async () => {
    const app = await start({ token: null, fetch: discover })
    const response = await app.inject({ method: 'GET', url: shelfUrl(UPCOMING_SHELVES.shows) })
    expect(response.statusCode).toBe(503)
  })

  it('answers 503 with no TMDB token', async () => {
    const app = await start({ token: null, fetch: discover })
    const response = await app.inject({ method: 'GET', url: UPCOMING_PATH })
    expect(response.statusCode).toBe(503)
    expect(response.json()).toMatchObject({
      message: 'Set TMDB_API_TOKEN to see what is new and coming soon.',
    })
  })

  it("answers a title's cast and director as people raven knows, each with a page", async () => {
    const app = await start({ token: 'test-token', fetch: described })
    const url = fillPath({
      path: UPCOMING_TITLE_PATH,
      params: {
        [UPCOMING_TITLE_PARAMS.type]: ITEM_TYPES.movie,
        [UPCOMING_TITLE_PARAMS.tmdbId]: '7',
      },
    })
    const response = await app.inject({ method: 'GET', url })
    expect(response.statusCode).toBe(200)
    const body: unknown = response.json()
    if (!isUpcomingDetails(body)) throw new Error(`Unexpected body: ${response.payload}`)
    expect(body.metacritic).toBeNull()
    expect(body.credits?.map(({ name, job, role }) => ({ name, job, role }))).toEqual([
      { name: 'Timothée Chalamet', job: CREDIT_JOBS.cast, role: 'Paul' },
      { name: 'Zendaya', job: CREDIT_JOBS.cast, role: 'Chani' },
      { name: 'Denis Villeneuve', job: CREDIT_JOBS.director, role: 'Director' },
    ])
    expect(body.credits?.[1]?.photoVersion).not.toBeNull()
    const again: unknown = (await app.inject({ method: 'GET', url })).json()
    if (!isUpcomingDetails(again)) throw new Error('Unexpected second body')
    expect(again.credits?.map((credit) => credit.personId)).toEqual(
      body.credits?.map((credit) => credit.personId),
    )
    const person = await app.inject({
      method: 'GET',
      url: fillPath({
        path: ROUTES.getPerson.path,
        params: { [ROUTE_PARAMS.id]: body.credits?.[1]?.personId ?? 0 },
      }),
    })
    expect(person.statusCode).toBe(200)
    const details: unknown = person.json()
    if (!isPersonDetails(details)) throw new Error(`Unexpected person: ${person.payload}`)
    expect(details.name).toBe('Zendaya')
  })

  it('answers 503 when TMDB fails', async () => {
    const app = await start({ token: 'test-token', fetch: down })
    const response = await app.inject({ method: 'GET', url: UPCOMING_PATH })
    expect(response.statusCode).toBe(503)
  })
})
