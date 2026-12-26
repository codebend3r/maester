import { ITEM_TYPES, type MatchItemType } from '@raven/core'
import { FIXTURE_SERVER } from '@raven/core/fixtureServer'
import { CONTENT_TYPES, HEADERS, HTTP_METHODS } from '@shared/server'
import type { OutboundFetch } from '@/outboundFetch'
import type { RequestsConfig } from '@/requests/requestsConfig'
import type { FakeMovie, FakeShow } from '@/test/fakeTmdb'

const { held, open, show, out } = FIXTURE_SERVER.upcoming

const { firstId, count, title: moreTitle } = FIXTURE_SERVER.upcomingMore

// TMDB's marks for a title, out of 10 as TMDB sends them.
type Votes = { average: number; count: number }

// A title of Coming soon as the fake TMDB knows it, on a shelf and on its own page alike.
type UpcomingFixture = {
  tmdbId: string
  title: string
  // The day it comes out, or came.
  released: string
  popularity: number
  // None for a title nobody has seen yet.
  votes: Votes | null
}

// TMDB's own figure for how popular a title is: the named ones ahead of the rest.
const POPULARITY = { named: 10, more: 5 } as const

const DAY_MS = 24 * 60 * 60 * 1000

/**
 * The days the titles come out: one far enough off that Coming soon always counts it as still to
 * come, and `out`'s, a month before the run, so Coming soon lists it as new and its scores show.
 */
const RELEASES = {
  toCome: '2030-05-17',
  out: new Date(Date.now() - 30 * DAY_MS).toISOString().slice(0, 10),
} as const

type ToComeProps = Pick<UpcomingFixture, 'tmdbId' | 'title'>

// One of the named titles still to come.
const toCome = ({ tmdbId, title }: ToComeProps): UpcomingFixture => ({
  tmdbId,
  title,
  released: RELEASES.toCome,
  popularity: POPULARITY.named,
  votes: null,
})

/**
 * The movie shelf's titles, the most popular first: the named ones, then those that fill the
 * shelf's own page past its first read.
 */
const SHELF_MOVIES: readonly UpcomingFixture[] = [
  toCome(held),
  toCome(open),
  {
    ...toCome(out),
    released: RELEASES.out,
    votes: { average: out.scores.tmdb / 10, count: 240 },
  },
  ...Array.from({ length: count }, (_, index) => ({
    ...toCome({ tmdbId: String(firstId + index), title: `${moreTitle} ${index + 1}` }),
    popularity: POPULARITY.more,
  })),
]

const SHELF_SHOWS: readonly UpcomingFixture[] = [toCome(show)]

// Coming soon's movies as the fixture's fake TMDB describes them on their own pages.
export const UPCOMING_MOVIES: FakeMovie[] = SHELF_MOVIES.map(
  ({ tmdbId, title, released, votes }) => ({
    id: Number(tmdbId),
    title,
    released,
    ...(votes === null ? {} : { voteAverage: votes.average }),
  }),
)

// What the fixture's fake MDBList holds: `out`'s scores alone, so every other title keeps TMDB's.
export const UPCOMING_SCORES = {
  [`${ITEM_TYPES.movie}:${out.tmdbId}`]: {
    metacritic: out.scores.metacritic,
    letterboxd: out.scores.letterboxd,
    imdb: out.scores.imdb,
  },
}

// Coming soon's show as the fixture's fake TMDB describes it on its own page.
export const UPCOMING_SHOWS: FakeShow[] = SHELF_SHOWS.map(({ tmdbId, title, released }) => ({
  id: Number(tmdbId),
  title,
  first: released,
  seasons: {},
}))

// Where the fixture's Radarr and Sonarr answer; nothing listens there, the fetch answers for them.
const ARR_ORIGINS = {
  [ITEM_TYPES.movie]: 'http://radarr.fixture',
  [ITEM_TYPES.show]: 'http://sonarr.fixture',
} as const satisfies Record<MatchItemType, string>

const QUALITY_PROFILE = { id: 4, name: 'HD-1080p', resolution: 1080 } as const

// The fixture's requests: both arrs on, letter folders under `/media`, and a budget that never runs out.
export const FIXTURE_REQUESTS: RequestsConfig = {
  arrs: {
    [ITEM_TYPES.movie]: { url: ARR_ORIGINS[ITEM_TYPES.movie], apiKey: 'fixture-radarr' },
    [ITEM_TYPES.show]: { url: ARR_ORIGINS[ITEM_TYPES.show], apiKey: 'fixture-sonarr' },
  },
  folders: { [ITEM_TYPES.movie]: '/media/movies', [ITEM_TYPES.show]: '/media/shows' },
  qualityProfile: QUALITY_PROFILE.name,
  dailyLimit: 100,
}

// Sonarr's and Radarr's v3 routes, as the fake answers them.
const ARR_ROUTES = {
  qualityProfiles: '/api/v3/qualityprofile',
  movieLookup: '/api/v3/movie/lookup/tmdb',
  seriesLookup: '/api/v3/series/lookup',
  movies: '/api/v3/movie',
  series: '/api/v3/series',
  command: '/api/v3/command',
  queue: '/api/v3/queue/details',
  calendar: '/api/v3/calendar',
} as const

// TMDB's `/discover` routes, as the fixture's fetch sees them, under the API's `/3`.
const TMDB_DISCOVER_ROUTES = { any: '/3/discover/', shows: '/3/discover/tv' } as const

// The query parameters the fake reads: a discover page, the genres a list is made of, and a title's TMDB id as each arr sends it.
const QUERY_KEYS = { page: 'page', genres: 'with_genres', tmdbId: 'tmdbId', term: 'term' } as const

// The prefix Sonarr's lookup term puts before a TMDB id.
const TMDB_TERM = 'tmdb:'

// How many results TMDB sends on a page of `/discover`.
const DISCOVER_PAGE_SIZE = 20

const json = (body: unknown): Response =>
  new Response(JSON.stringify(body), { headers: { [HEADERS.contentType]: CONTENT_TYPES.json } })

// TMDB's `/discover` result for a title, as Coming soon's shelves read one.
const discovered = ({ tmdbId, title, released, popularity, votes }: UpcomingFixture) => ({
  id: Number(tmdbId),
  title,
  name: title,
  release_date: released,
  first_air_date: released,
  poster_path: `/poster${tmdbId}.jpg`,
  popularity,
  ...(votes === null ? {} : { vote_average: votes.average, vote_count: votes.count }),
})

// A `/discover` shelf: no documentaries or anime, the lists made of a genre, and every movie or the show, a page at a time.
const discover = (url: URL): Response => {
  const isOfGenre = url.searchParams.has(QUERY_KEYS.genres)
  const listed = url.pathname === TMDB_DISCOVER_ROUTES.shows ? SHELF_SHOWS : SHELF_MOVIES
  const titles = isOfGenre ? [] : listed
  const start = (Number(url.searchParams.get(QUERY_KEYS.page) ?? 1) - 1) * DISCOVER_PAGE_SIZE
  const results = titles.slice(start, start + DISCOVER_PAGE_SIZE).map(discovered)
  return json({ total_results: titles.length, results })
}

// The TMDB ids the fixture's arrs hold: `held` from the start, and each title added since.
const holdings = new Set<string>([held.tmdbId])

const titleOf = (tmdbId: string): string =>
  [...SHELF_SHOWS, ...SHELF_MOVIES].find((each) => each.tmdbId === tmdbId)?.title ?? tmdbId

// The arr's record of a title, which it sends back whole to add it; an id once it holds it.
const recordOf = (tmdbId: string) => ({
  title: titleOf(tmdbId),
  tmdbId: Number(tmdbId),
  ...(holdings.has(tmdbId) ? { id: Number(tmdbId) } : {}),
})

const tmdbIdIn = (body: BodyInit | null | undefined): string => {
  const parsed: unknown = JSON.parse(typeof body === 'string' ? body : '{}')
  return typeof parsed === 'object' && parsed !== null && QUERY_KEYS.tmdbId in parsed
    ? String(parsed.tmdbId)
    : ''
}

type ArrAnswerProps = { url: URL; init: RequestInit }

/**
 * Radarr and Sonarr as Coming soon talks to them. Radarr's TMDB lookup never carries an id, as
 * the real one's does not, so a held movie is found in its library; Sonarr's lookup does.
 * Every title waits in the queue once it is searched for.
 */
const arrAnswer = ({ url, init }: ArrAnswerProps): Response => {
  const method = init.method ?? HTTP_METHODS.get
  const path = url.pathname
  const tmdbId =
    url.searchParams.get(QUERY_KEYS.tmdbId) ??
    (url.searchParams.get(QUERY_KEYS.term) ?? '').replace(TMDB_TERM, '')
  if (path === ARR_ROUTES.qualityProfiles) {
    const { id, name, resolution } = QUALITY_PROFILE
    return json([{ id, name, items: [{ allowed: true, quality: { resolution } }] }])
  }
  if (path === ARR_ROUTES.movieLookup) return json({ ...recordOf(tmdbId), id: null })
  if (path === ARR_ROUTES.seriesLookup) return json([recordOf(tmdbId)])
  if (method === HTTP_METHODS.get && path === ARR_ROUTES.movies) {
    return json(holdings.has(tmdbId) ? [{ id: Number(tmdbId) }] : [])
  }
  // Neither arr lists a title still to come: the fixture's requests are Raven's own.
  if (path === ARR_ROUTES.calendar) return json([])
  if (method === HTTP_METHODS.get && path === ARR_ROUTES.series) return json([])
  if (method === HTTP_METHODS.post && (path === ARR_ROUTES.movies || path === ARR_ROUTES.series)) {
    const asked = tmdbIdIn(init.body)
    holdings.add(asked)
    return json({ id: Number(asked) })
  }
  if (method === HTTP_METHODS.post && path === ARR_ROUTES.command) return json({ id: 1 })
  if (path.startsWith(`${ARR_ROUTES.command}/`)) return json({ status: 'completed' })
  if (path === ARR_ROUTES.queue) return json([{ status: 'queued' }])
  if (path.startsWith(`${ARR_ROUTES.movies}/`)) return json({ hasFile: false })
  if (path.startsWith(`${ARR_ROUTES.series}/`)) {
    return json({ statistics: { episodeFileCount: 0 } })
  }
  return new Response(`The fixture's downloader has no ${method} ${path}`, { status: 404 })
}

const isArrOrigin = (origin: string): boolean =>
  Object.values(ARR_ORIGINS).some((each) => each === origin)

type FixtureRequestsFetchProps = { tmdb: OutboundFetch }

/**
 * The fixture's one fetch: TMDB's `/discover` for Coming soon's shelves, the fake Radarr and
 * Sonarr at their origins, and the fixture's fake TMDB for everything else.
 */
export const fixtureRequestsFetch =
  ({ tmdb }: FixtureRequestsFetchProps): OutboundFetch =>
  async (call) => {
    const url = new URL(call.url)
    if (isArrOrigin(url.origin)) return arrAnswer({ url, init: call.init })
    if (url.pathname.startsWith(TMDB_DISCOVER_ROUTES.any)) return discover(url)
    return tmdb(call)
  }
