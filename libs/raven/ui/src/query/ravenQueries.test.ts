import { describe, expect, it } from 'bun:test'
import {
  type FetchQueryOptions,
  QueryClient,
  QueryObserver,
  type QueryKey,
  skipToken,
  useQuery,
} from '@tanstack/react-query'
import {
  ALBUM_TYPES,
  type AlbumSummary,
  type ApiClient,
  createApiClient,
  ITEM_TYPES,
  MATCH_STATES,
  MATCH_SUBJECT_KINDS,
  LISTING_PAGE,
  MEDIA_SORTS,
  MIX_KINDS,
  MUSIC_PAGE,
  MUSIC_SORTS,
  SHELF_ORDERS,
  WATCHED_FILTERS,
} from '@raven/core'
import { KEY_ROOTS } from '@/query/keys'
import { HISTORY_SHOWS, type RavenQueries, ravenQueriesFor } from '@/query/ravenQueries'
import { waitFor } from '@testing-library/react'
import { itemDetails, track } from '@/test/fixtures'
import { renderQueryHook } from '@/test/renderQueryHook'
import { recordingApi } from '@/test/recordingApi'

// The addresses a run asks the server for, whether or not the answer passes its guard.
const requested = async (run: (api: ApiClient) => Promise<unknown>): Promise<string[]> => {
  const { api, calls } = recordingApi({ body: null })
  await run(api).catch(() => null)
  return calls.map(({ url }) => url)
}

// A query's key as any key, to hold it against the key it should be.
const plainKey = (key: QueryKey): QueryKey => key

// A query of `ravenQueriesFor`, picked out by what it is called with.
type QueryPick<TData, TKey extends QueryKey> = (
  queries: RavenQueries,
) => FetchQueryOptions<TData, Error, TData, TKey>

type AskingProps<TData, TKey extends QueryKey> = {
  name: string
  key: QueryKey
  pick: QueryPick<TData, TKey>
  call: (api: ApiClient) => Promise<unknown>
}

/**
 * A query, the key it is filed under, and the call it makes, so a query
 * asks the server just as calling the client does.
 */
const asking = <TData, TKey extends QueryKey>({
  name,
  key,
  pick,
  call,
}: AskingProps<TData, TKey>) => ({
  name,
  key,
  keyOf: (queries: RavenQueries): QueryKey => pick(queries).queryKey,
  fetch: (api: ApiClient): Promise<TData> =>
    new QueryClient().fetchQuery(pick(ravenQueriesFor(api))),
  call,
})

type WaitingProps<TData, TKey extends QueryKey> = {
  name: string
  key: QueryKey
  pick: QueryPick<TData, TKey>
}

// A query still waiting on what it needs, and the key it is filed under meanwhile.
const waiting = <TData, TKey extends QueryKey>({ name, key, pick }: WaitingProps<TData, TKey>) => ({
  name,
  key,
  keyOf: (queries: RavenQueries): QueryKey => pick(queries).queryKey,
  queryFnOf: (queries: RavenQueries): unknown => pick(queries).queryFn,
})

const ALBUM: AlbumSummary = {
  id: 1,
  libraryId: 2,
  title: 'OK Computer',
  sortTitle: 'OK Computer',
  releaseDate: null,
  year: 1997,
  type: ALBUM_TYPES.album,
  artists: [{ id: 1, name: 'Radiohead' }],
  isCompilation: false,
  trackCount: 12,
  duration: 3200,
  coverVersion: null,
  match: MATCH_STATES.matched,
  addedAt: '2026-01-01T00:00:00Z',
}

const LISTING = { libraryId: 2, search: 'bus', sort: MEDIA_SORTS.title, seed: 4 } as const
const LISTING_AT = { ...LISTING, offset: 120 } as const
const FILTERS = { genre: ['Drama'], watched: [WATCHED_FILTERS.unwatched] }

const LISTING_INDEX = { libraryId: 2, search: 'bus', sort: MEDIA_SORTS.title } as const
const MATCH = {
  type: ITEM_TYPES.movie,
  query: 'Busboys',
  year: 2026,
  libraryId: 2,
  subject: { kind: MATCH_SUBJECT_KINDS.media, id: 7 },
} as const

// Every query that asks the server for something.
const QUERIES = [
  asking({
    name: 'videoFramesQuery',
    key: ['media', 7, 'frames'],
    pick: (queries) => queries.videoFramesQuery(7),
    call: (api) => api.getVideoFrames(7),
  }),
  asking({
    name: 'librariesQuery',
    key: ['libraries'],
    pick: (queries) => queries.librariesQuery,
    call: (api) => api.listLibraries(),
  }),
  asking({
    name: 'libraryQuery',
    key: ['libraries', 2],
    pick: (queries) => queries.libraryQuery(2),
    call: (api) => api.getLibrary(2),
  }),
  asking({
    name: 'mediaListQuery',
    key: ['libraries', 2, 'media', { search: 'bus', sort: 'title', seed: 4 }],
    pick: (queries) => queries.mediaListQuery(LISTING),
    call: (api) => api.listMedia(LISTING),
  }),
  asking({
    name: 'seasonPageQuery',
    key: [
      'libraries',
      2,
      'shows',
      'seasons',
      { search: 'bus', sort: 'title', seed: 4, offset: 120 },
    ],
    pick: (queries) => queries.seasonPageQuery(LISTING_AT),
    call: (api) => api.listSeasonPage({ ...LISTING_AT, limit: LISTING_PAGE.size }),
  }),
  asking({
    name: 'mediaPageQuery',
    key: ['libraries', 2, 'media', 'page', { search: 'bus', sort: 'title', seed: 4, offset: 120 }],
    pick: (queries) => queries.mediaPageQuery(LISTING_AT),
    call: (api) => api.listMediaPage({ ...LISTING_AT, limit: LISTING_PAGE.size }),
  }),
  asking({
    name: 'showPageQuery',
    key: ['libraries', 2, 'shows', 'page', { search: 'bus', sort: 'title', seed: 4, offset: 120 }],
    pick: (queries) => queries.showPageQuery(LISTING_AT),
    call: (api) => api.listShowPage({ ...LISTING_AT, limit: LISTING_PAGE.size }),
  }),
  asking({
    name: 'mediaIndexQuery',
    key: ['libraries', 2, 'media', 'index', { search: 'bus', sort: 'title' }],
    pick: (queries) => queries.mediaIndexQuery(LISTING_INDEX),
    call: (api) => api.getMediaIndex(LISTING_INDEX),
  }),
  asking({
    name: 'showIndexQuery',
    key: ['libraries', 2, 'shows', 'index', { search: 'bus', sort: 'title' }],
    pick: (queries) => queries.showIndexQuery(LISTING_INDEX),
    call: (api) => api.getShowIndex(LISTING_INDEX),
  }),
  asking({
    name: 'mediaPageQuery of a narrowed listing',
    key: [
      'libraries',
      2,
      'media',
      'page',
      { search: 'bus', sort: 'title', seed: 4, offset: 120, filters: FILTERS },
    ],
    pick: (queries) => queries.mediaPageQuery({ ...LISTING_AT, filters: FILTERS }),
    call: (api) => api.listMediaPage({ ...LISTING_AT, limit: LISTING_PAGE.size, filters: FILTERS }),
  }),
  asking({
    name: 'showIndexQuery with nothing picked',
    key: ['libraries', 2, 'shows', 'index', { search: 'bus', sort: 'title' }],
    pick: (queries) => queries.showIndexQuery({ ...LISTING_INDEX, filters: { genre: [] } }),
    call: (api) => api.getShowIndex(LISTING_INDEX),
  }),
  asking({
    name: 'listingFacetsQuery',
    key: ['libraries', 2, 'filters', { search: 'bus', filters: FILTERS }],
    pick: (queries) =>
      queries.listingFacetsQuery({ libraryId: 2, search: 'bus', filters: FILTERS }),
    call: (api) => api.getListingFacets({ ...LISTING_INDEX, filters: FILTERS }),
  }),
  asking({
    name: 'historyQuery for what was watched',
    key: ['libraries', 2, 'history', { show: 'watched', limit: 50 }],
    pick: (queries) =>
      queries.historyQuery({ libraryId: 2, show: HISTORY_SHOWS.watched, limit: 50 }),
    call: (api) => api.listHistory({ libraryId: 2, limit: 50, watchedOnly: true }),
  }),
  asking({
    name: 'historyQuery for everything that played',
    key: ['libraries', 2, 'history', { show: 'all', limit: 50 }],
    pick: (queries) => queries.historyQuery({ libraryId: 2, show: HISTORY_SHOWS.all, limit: 50 }),
    call: (api) => api.listHistory({ libraryId: 2, limit: 50, watchedOnly: false }),
  }),
  asking({
    name: 'inProgressQuery',
    key: ['libraries', 2, 'in-progress'],
    pick: (queries) => queries.inProgressQuery(2),
    call: (api) => api.listInProgress(2),
  }),
  asking({
    name: 'libraryFavouritesQuery',
    key: ['libraries', 2, 'favourites'],
    pick: (queries) => queries.libraryFavouritesQuery(2),
    call: (api) => api.listLibraryFavourites(2),
  }),
  asking({
    name: 'libraryCountsQuery',
    key: ['libraries', 2, 'counts'],
    pick: (queries) => queries.libraryCountsQuery(2),
    call: (api) => api.getLibraryCounts(2),
  }),
  asking({
    name: 'libraryFavouriteTitlesQuery',
    key: ['favourites', 'titles', 2],
    pick: (queries) => queries.libraryFavouriteTitlesQuery(2),
    call: (api) => api.listLibraryFavouriteTitles(2),
  }),
  asking({
    name: 'heroQuery',
    key: ['home', 'hero'],
    pick: (queries) => queries.heroQuery,
    call: (api) => api.getHero(),
  }),
  asking({
    name: 'upcomingQuery',
    key: ['upcoming'],
    pick: (queries) => queries.upcomingQuery,
    call: (api) => api.getUpcoming(),
  }),
  asking({
    name: 'upcomingSearchQuery',
    key: ['upcoming', 'search', 'dune'],
    pick: (queries) => queries.upcomingSearchQuery('dune'),
    call: (api) => api.searchUpcoming('dune'),
  }),
  asking({
    name: 'requestsQuery',
    key: ['requests'],
    pick: (queries) => queries.requestsQuery,
    call: (api) => api.listRequests(),
  }),
  asking({
    name: 'everyonesRequestsQuery',
    key: ['requests', 'everyone'],
    pick: (queries) => queries.everyonesRequestsQuery,
    call: (api) => api.listEveryonesRequests(),
  }),
  asking({
    name: 'albumQuery',
    key: ['music', 'albums', 4],
    pick: (queries) => queries.albumQuery(4),
    call: (api) => api.getAlbum(4),
  }),
  asking({
    name: 'artistQuery',
    key: ['music', 'artists', 5],
    pick: (queries) => queries.artistQuery(5),
    call: (api) => api.getArtist(5),
  }),
  asking({
    name: 'notificationsQuery',
    key: ['notifications'],
    pick: (queries) => queries.notificationsQuery,
    call: (api) => api.listNotifications(),
  }),
  asking({
    name: 'sagasQuery',
    key: ['libraries', 2, 'sagas'],
    pick: (queries) => queries.sagasQuery(2),
    call: (api) => api.listSagas(2),
  }),
  asking({
    name: 'studiosQuery for every library',
    key: ['home', 'studios'],
    pick: (queries) => queries.studiosQuery(null),
    call: (api) => api.listStudios(),
  }),
  asking({
    name: 'studiosQuery for one library',
    key: ['libraries', 2, 'studios'],
    pick: (queries) => queries.studiosQuery(2),
    call: (api) => api.listLibraryStudios(2),
  }),
  asking({
    name: 'studioQuery for every library',
    key: ['home', 'studios', 'hbo'],
    pick: (queries) => queries.studioQuery({ studioKey: 'hbo', libraryId: null }),
    call: (api) => api.getStudio('hbo'),
  }),
  asking({
    name: 'studioQuery for one library',
    key: ['libraries', 2, 'studios', 'hbo'],
    pick: (queries) => queries.studioQuery({ studioKey: 'hbo', libraryId: 2 }),
    call: (api) => api.getLibraryStudio({ libraryId: 2, key: 'hbo' }),
  }),
  asking({
    name: 'unmatchedQuery',
    key: ['libraries', 2, 'unmatched'],
    pick: (queries) => queries.unmatchedQuery(2),
    call: (api) => api.listUnmatched(2),
  }),
  asking({
    name: 'duplicatesQuery',
    key: ['libraries', 2, 'duplicates'],
    pick: (queries) => queries.duplicatesQuery(2),
    call: (api) => api.listDuplicates(2),
  }),
  asking({
    name: 'dolbyVisionQuery',
    key: ['libraries', 2, 'dolby-vision'],
    pick: (queries) => queries.dolbyVisionQuery(2),
    call: (api) => api.listDolbyVision(2),
  }),
  asking({
    name: 'favouritesQuery',
    key: ['favourites'],
    pick: (queries) => queries.favouritesQuery,
    call: (api) => api.listFavourites(),
  }),
  asking({
    name: 'favouriteTitlesQuery',
    key: ['favourites', 'titles'],
    pick: (queries) => queries.favouriteTitlesQuery,
    call: (api) => api.listFavouriteTitles(),
  }),
  asking({
    name: 'favouriteAlbumsQuery',
    key: ['favourites', 'albums'],
    pick: (queries) => queries.favouriteAlbumsQuery,
    call: (api) => api.listFavouriteAlbums(),
  }),
  asking({
    name: 'favouriteArtistsQuery',
    key: ['favourites', 'artists'],
    pick: (queries) => queries.favouriteArtistsQuery,
    call: (api) => api.listFavouriteArtists(),
  }),
  asking({
    name: 'playlistsQuery',
    key: ['playlists', 'list'],
    pick: (queries) => queries.playlistsQuery,
    call: (api) => api.listPlaylists(),
  }),
  asking({
    name: 'playlistQuery',
    key: ['playlists', 5],
    pick: (queries) => queries.playlistQuery(5),
    call: (api) => api.getPlaylist(5),
  }),
  asking({
    name: 'scrobblingQuery',
    key: ['scrobbling'],
    pick: (queries) => queries.scrobblingQuery,
    call: (api) => api.getScrobbling(),
  }),
  asking({
    name: 'mixesQuery',
    key: ['music', 'mixes'],
    pick: (queries) => queries.mixesQuery,
    call: (api) => api.listMixes(),
  }),
  asking({
    name: 'mixQuery',
    key: ['music', 'mixes', 'rediscover'],
    pick: (queries) => queries.mixQuery(MIX_KINDS.rediscover),
    call: (api) => api.getMix(MIX_KINDS.rediscover),
  }),
  asking({
    name: 'recentMusicQuery',
    key: ['music', 'recent'],
    pick: (queries) => queries.recentMusicQuery,
    call: (api) => api.getRecentAlbums(),
  }),
  asking({
    name: 'lyricsQuery',
    key: ['music', 'tracks', 101, 'lyrics'],
    pick: (queries) => queries.lyricsQuery(101),
    call: (api) => api.getLyrics(101),
  }),
  asking({
    name: 'homeInProgressQuery',
    key: ['home', 'in-progress'],
    pick: (queries) => queries.homeInProgressQuery,
    call: (api) => api.getHomeInProgress(),
  }),
  asking({
    name: 'homeRowQuery',
    key: ['home', 'rows', 4, 'released'],
    pick: (queries) => queries.homeRowQuery({ libraryId: 4, order: SHELF_ORDERS.released }),
    call: (api) => api.getHomeRow({ libraryId: 4, order: SHELF_ORDERS.released }),
  }),
  asking({
    name: 'homeSearchQuery',
    key: ['home', 'search', 'bus'],
    pick: (queries) => queries.homeSearchQuery('bus'),
    call: (api) => api.searchHome('bus'),
  }),
  asking({
    name: 'peopleSearchQuery',
    key: ['home', 'people', 'nolan'],
    pick: (queries) => queries.peopleSearchQuery('nolan'),
    call: (api) => api.searchPeople('nolan'),
  }),
  asking({
    name: 'mediaQuery',
    key: ['media', 7],
    pick: (queries) => queries.mediaQuery(7),
    call: (api) => api.getMedia(7),
  }),
  asking({
    name: 'tracksQuery',
    key: ['media', 7, 'tracks'],
    pick: (queries) => queries.tracksQuery(7),
    call: (api) => api.getTracks(7),
  }),
  asking({
    name: 'mediaLocationQuery',
    key: ['media', 7, 'location'],
    pick: (queries) => queries.mediaLocationQuery(7),
    call: (api) => api.getMediaLocation(7),
  }),
  asking({
    name: 'itemImagesQuery',
    key: ['items', 40, 'images', 3],
    pick: (queries) => queries.itemImagesQuery({ id: 40, libraryId: 3 }),
    call: (api) => api.getItemImages({ id: 40, libraryId: 3 }),
  }),
  asking({
    name: 'itemImagesQuery for one split card',
    key: [KEY_ROOTS.items, 40, KEY_ROOTS.images, 3, 71],
    pick: (queries) => queries.itemImagesQuery({ id: 40, libraryId: 3, file: 71 }),
    call: (api) => api.getItemImages({ id: 40, libraryId: 3, file: 71 }),
  }),
  asking({
    name: 'itemMetadataQuery',
    key: ['items', 40, 'metadata'],
    pick: (queries) => queries.itemMetadataQuery(40),
    call: (api) => api.getItemMetadata(40),
  }),
  asking({
    name: 'nextEpisodeQuery',
    key: ['items', 4, 'next'],
    pick: (queries) => queries.nextEpisodeQuery(4),
    call: (api) => api.nextEpisode({ id: 4 }),
  }),
  asking({
    name: 'personQuery',
    key: ['people', 3],
    pick: (queries) => queries.personQuery(3),
    call: (api) => api.getPerson(3),
  }),
  asking({
    name: 'matchSearchQuery',
    key: ['match', 'movie', 'Busboys', 2026, 2, 'media', 7],
    pick: (queries) => queries.matchSearchQuery(MATCH),
    call: (api) => api.searchMatches(MATCH),
  }),
  asking({
    name: 'browseQuery at the top',
    key: ['browse', null],
    pick: (queries) => queries.browseQuery(null),
    call: (api) => api.browse(),
  }),
  asking({
    name: 'browseQuery in a folder',
    key: ['browse', '/media'],
    pick: (queries) => queries.browseQuery('/media'),
    call: (api) => api.browse('/media'),
  }),
  asking({
    name: 'lockQuery',
    key: ['lock'],
    pick: (queries) => queries.lockQuery,
    call: (api) => api.getLock(),
  }),
  asking({
    name: 'adminLockQuery',
    key: ['admin'],
    pick: (queries) => queries.adminLockQuery,
    call: (api) => api.getAdminLock(),
  }),
  asking({
    name: 'liveStreamsQuery',
    key: ['streams'],
    pick: (queries) => queries.liveStreamsQuery,
    call: (api) => api.listLiveStreams(),
  }),
  asking({
    name: 'bugReportsQuery',
    key: ['reports'],
    pick: (queries) => queries.bugReportsQuery,
    call: (api) => api.listBugReports(),
  }),
  asking({
    name: 'metadataHealthQuery',
    key: ['health', 'metadata'],
    pick: (queries) => queries.metadataHealthQuery,
    call: (api) => api.getMetadataHealth(),
  }),
  asking({
    name: 'playbackSettingsQuery',
    key: ['settings', 'playback'],
    pick: (queries) => queries.playbackSettingsQuery,
    call: (api) => api.getPlaybackSettings(),
  }),
  asking({
    name: 'displaySettingsQuery',
    key: ['settings', 'display'],
    pick: (queries) => queries.displaySettingsQuery,
    call: (api) => api.getDisplaySettings(),
  }),
  asking({
    name: 'authConfigQuery',
    key: ['auth', 'config'],
    pick: (queries) => queries.authConfigQuery,
    call: (api) => api.getAuthConfig(),
  }),
  asking({
    name: 'accountQuery',
    key: ['auth', 'account', 'user-1'],
    pick: (queries) => queries.accountQuery('user-1'),
    call: (api) => api.getMe(),
  }),
  asking({
    name: 'membersQuery',
    key: ['auth', 'members', 'user-1'],
    pick: (queries) => queries.membersQuery('user-1'),
    call: (api) => api.listMembers(),
  }),
]

// Queries still waiting on what they need, which ask the server for nothing until it comes.
const WAITING = [
  waiting({
    name: 'libraryQuery',
    key: ['libraries', null],
    pick: (queries) => queries.libraryQuery(null),
  }),
  waiting({
    name: 'historyQuery',
    key: ['libraries', null, 'history', { show: 'all', limit: 50 }],
    pick: (queries) =>
      queries.historyQuery({ libraryId: null, show: HISTORY_SHOWS.all, limit: 50 }),
  }),
  waiting({
    name: 'sagasQuery',
    key: ['libraries', null, 'sagas'],
    pick: (queries) => queries.sagasQuery(null),
  }),
  waiting({
    name: 'homeSearchQuery',
    key: ['home', 'search', ''],
    pick: (queries) => queries.homeSearchQuery(''),
  }),
  waiting({
    name: 'peopleSearchQuery',
    key: ['home', 'people', ''],
    pick: (queries) => queries.peopleSearchQuery(''),
  }),
  waiting({
    name: 'mediaQuery',
    key: ['media', null],
    pick: (queries) => queries.mediaQuery(null),
  }),
  waiting({
    name: 'itemQuery',
    key: ['items', null],
    pick: (queries) => queries.itemQuery(null),
  }),
  waiting({
    name: 'personQuery',
    key: ['people', null],
    pick: (queries) => queries.personQuery(null),
  }),
  waiting({
    name: 'matchSearchQuery',
    key: ['match', 'movie', '', 2026, 2, 'media', 7],
    pick: (queries) => queries.matchSearchQuery({ ...MATCH, query: '' }),
  }),
  waiting({
    name: 'playlistQuery',
    key: ['playlists', null],
    pick: (queries) => queries.playlistQuery(null),
  }),
  waiting({
    name: 'mixQuery',
    key: ['music', 'mixes', null],
    pick: (queries) => queries.mixQuery(null),
  }),
  waiting({
    name: 'lyricsQuery',
    key: ['music', 'tracks', null, 'lyrics'],
    pick: (queries) => queries.lyricsQuery(null),
  }),
  waiting({
    name: 'accountQuery',
    key: ['auth', 'account', null],
    pick: (queries) => queries.accountQuery(null),
  }),
]

describe('ravenQueriesFor', () => {
  it('keys an item under its shared key and fetches it through the client it is given', async () => {
    const item = itemDetails({ id: 5 })
    const { api, calls } = recordingApi({ body: item })
    const query = ravenQueriesFor(api).itemQuery(5)
    const cache = new QueryClient()
    expect(plainKey(query.queryKey)).toEqual(['items', 5])
    expect(await cache.fetchQuery(query)).toEqual(item)
    expect(calls.map(({ url }) => url)).toEqual(['/api/items/5'])
    cache.clear()
  })

  QUERIES.forEach(({ name, key, keyOf, fetch, call }) =>
    it(`${name} is filed under its key and asks as the client does`, async () => {
      expect(key).toEqual(keyOf(ravenQueriesFor(recordingApi({ body: null }).api)))
      const asked = await requested(fetch)
      expect(asked).toHaveLength(1)
      expect(asked).toEqual(await requested(call))
    }),
  )

  it("asks for a video's frames again only while the server makes more", async () => {
    const frames = { version: '5', interval: 5, count: 12, step: 2, isDone: false }
    const queries = ravenQueriesFor(recordingApi({ body: frames }).api)
    const query = queries.videoFramesQuery(7)
    const cache = new QueryClient()
    const observer = new QueryObserver(cache, query)
    const nextAsk = () => {
      const { refetchInterval } = observer.options
      return typeof refetchInterval === 'function'
        ? refetchInterval(observer.getCurrentQuery())
        : refetchInterval
    }
    expect(nextAsk()).toBe(false)
    cache.setQueryData(query.queryKey, { ...frames, step: null })
    expect(nextAsk()).toBe(2_000)
    cache.setQueryData(query.queryKey, frames)
    expect(nextAsk()).toBe(10_000)
    cache.setQueryData(query.queryKey, { ...frames, step: 1, isDone: true })
    expect(nextAsk()).toBe(false)
    expect(queries.videoFramesQuery(null).queryFn).toBe(skipToken)
    observer.destroy()
    cache.clear()
  })

  it("reads an audiobook's chapters from its markers, under their key, and asks nothing for no track", async () => {
    const chapters = [{ start: 0, end: 60, title: 'Opening' }]
    const { api, calls } = recordingApi({ body: { intro: null, credits: null, chapters } })
    const query = ravenQueriesFor(api).chaptersQuery(7)
    expect(plainKey(query.queryKey)).toEqual(['media', 7, 'markers'])
    const cache = new QueryClient()
    const { result } = renderQueryHook({ client: cache, hook: () => useQuery(query) })
    await waitFor(() => expect(result.current.data).toEqual(chapters))
    expect(calls.map(({ url }) => url)).toEqual(['/api/media/7/markers'])
    expect(ravenQueriesFor(api).chaptersQuery(null).queryFn).toBe(skipToken)
    cache.clear()
  })

  it("keeps a library's newest albums, asking for them newest first", async () => {
    const albums = [1, 2, 3].map((id) => ({ ...ALBUM, id }))
    const { api, calls } = recordingApi({ body: albums })
    const recent = { libraryId: 2, limit: 2, sort: MUSIC_SORTS.added }
    const query = ravenQueriesFor(api).recentAlbumsQuery(recent)
    expect(plainKey(query.queryKey)).toEqual([
      'libraries',
      2,
      'albums',
      'recent',
      { limit: 2, sort: 'added' },
    ])
    const cache = new QueryClient()
    const { result } = renderQueryHook({ client: cache, hook: () => useQuery(query) })
    await waitFor(() => expect((result.current.data ?? []).map(({ id }) => id)).toEqual([1, 2]))
    expect(calls.map(({ url }) => url)).toEqual(['/api/libraries/2/albums?sort=added&limit=2'])
    cache.clear()
  })

  it("asks for a library's latest releases by when they came out, under a key of their own", async () => {
    const { api, calls } = recordingApi({ body: [ALBUM] })
    const latest = { libraryId: 2, limit: 2, sort: MUSIC_SORTS.release }
    const query = ravenQueriesFor(api).recentAlbumsQuery(latest)
    expect(plainKey(query.queryKey)).not.toEqual([
      'libraries',
      2,
      'albums',
      'recent',
      { limit: 2, sort: 'added' },
    ])
    const cache = new QueryClient()
    const { result } = renderQueryHook({ client: cache, hook: () => useQuery(query) })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(calls.map(({ url }) => url)).toEqual(['/api/libraries/2/albums?sort=release&limit=2'])
    cache.clear()
  })

  it('keeps only the account’s own playlists, under the playlists’ key', async () => {
    const playlist = {
      name: 'Mix',
      trackCount: 1,
      duration: 200,
      createdAt: '2026-10-01T00:00:00Z',
      updatedAt: '2026-10-01T00:00:00Z',
      isShared: true,
    }
    const { api } = recordingApi({
      body: [
        { ...playlist, id: 1, isOwn: true },
        { ...playlist, id: 2, isOwn: false },
      ],
    })
    const query = ravenQueriesFor(api).ownPlaylistsQuery
    expect(plainKey(query.queryKey)).toEqual(['playlists', 'list'])
    const cache = new QueryClient()
    const { result } = renderQueryHook({ client: cache, hook: () => useQuery(query) })
    await waitFor(() => expect((result.current.data ?? []).map(({ id }) => id)).toEqual([1]))
    cache.clear()
  })

  it("counts a library's songs from a page of one, under the music's key", async () => {
    const { api, calls } = recordingApi({ body: { tracks: [track()], total: 42 } })
    const query = ravenQueriesFor(api).songCountQuery({ libraryId: 2, search: 'dawn' })
    expect(plainKey(query.queryKey)).toEqual([
      'music',
      'songs',
      'count',
      { libraryId: 2, search: 'dawn' },
    ])
    expect(query.queryKey.slice(0, 1)).toEqual(['music'])
    const cache = new QueryClient()
    const { result } = renderQueryHook({ client: cache, hook: () => useQuery(query) })
    await waitFor(() => expect(result.current.data).toBe(42))
    expect(calls.map(({ url }) => url)).toEqual([
      '/api/libraries/2/tracks?sort=title&limit=1&q=dawn',
    ])
    cache.clear()
  })

  it("pages through each library's songs to its end, then the next library's", async () => {
    const { api, calls } = recordingApi({ body: { tracks: [track()], total: 2 } })
    const query = ravenQueriesFor(api).songsQuery({
      libraryIds: [2, 3],
      search: '',
      sort: MUSIC_SORTS.title,
    })
    const cache = new QueryClient()
    const songs = await cache.fetchInfiniteQuery({ ...query, pages: 4 })
    const page = `limit=${MUSIC_PAGE.most}`
    expect(calls.map(({ url }) => url)).toEqual([
      `/api/libraries/2/tracks?sort=title&${page}`,
      `/api/libraries/2/tracks?sort=title&${page}&offset=1`,
      `/api/libraries/3/tracks?sort=title&${page}`,
      `/api/libraries/3/tracks?sort=title&${page}&offset=1`,
    ])
    expect(songs.pages).toHaveLength(4)
    expect(query.getNextPageParam(songs.pages[3]!, songs.pages, { at: 1, offset: 1 }, [])).toBe(
      null,
    )
    expect(
      ravenQueriesFor(api).songsQuery({ libraryIds: [], search: '', sort: MUSIC_SORTS.title })
        .queryFn,
    ).toBe(skipToken)
    cache.clear()
  })

  it('deals a random listing of songs by its seed, and a new seed reads it anew', async () => {
    const { api, calls } = recordingApi({ body: { tracks: [track()], total: 1 } })
    type ShuffledProps = { seed: number }
    const shuffled = ({ seed }: ShuffledProps) =>
      ravenQueriesFor(api).songsQuery({
        libraryIds: [2, 3],
        search: '',
        sort: MUSIC_SORTS.random,
        seed,
      })
    const cache = new QueryClient()
    await cache.fetchInfiniteQuery({ ...shuffled({ seed: 7 }), pages: 2 })
    const page = `limit=${MUSIC_PAGE.most}`
    expect(calls.map(({ url }) => url)).toEqual([
      `/api/libraries/2/tracks?sort=random&seed=7&${page}`,
      `/api/libraries/3/tracks?sort=random&seed=7&${page}`,
    ])
    expect(shuffled({ seed: 8 }).queryKey).not.toEqual(shuffled({ seed: 7 }).queryKey)
    cache.clear()
  })

  it('passes over a library with no songs, so no page between two others is empty', async () => {
    const asked: string[] = []
    const api = createApiClient({
      fetch: async (url) => {
        asked.push(url)
        const body = url.includes('/libraries/3/')
          ? { tracks: [], total: 0 }
          : { tracks: [track()], total: 1 }
        return {
          ok: true,
          status: 200,
          statusText: 'OK',
          json: async () => body,
          text: async () => JSON.stringify(body),
        }
      },
    })
    const query = ravenQueriesFor(api).songsQuery({
      libraryIds: [2, 3, 4],
      search: '',
      sort: MUSIC_SORTS.title,
    })
    const cache = new QueryClient()
    const songs = await cache.fetchInfiniteQuery({ ...query, pages: 3 })
    expect(songs.pages.map(({ at, tracks }) => [at, tracks.length])).toEqual([
      [0, 1],
      [2, 1],
    ])
    expect(asked.map((url) => url.split('?')[0])).toEqual([
      '/api/libraries/2/tracks',
      '/api/libraries/3/tracks',
      '/api/libraries/4/tracks',
    ])
    cache.clear()
  })

  it('ends with an empty page when the last libraries have no songs', async () => {
    const { api } = recordingApi({ body: { tracks: [], total: 0 } })
    const query = ravenQueriesFor(api).songsQuery({
      libraryIds: [2, 3],
      search: '',
      sort: MUSIC_SORTS.title,
    })
    const cache = new QueryClient()
    const songs = await cache.fetchInfiniteQuery(query)
    expect(songs.pages).toEqual([{ tracks: [], total: 0, at: 1, offset: 0 }])
    expect(query.getNextPageParam(songs.pages[0]!, songs.pages, { at: 0, offset: 0 }, [])).toBe(
      null,
    )
    cache.clear()
  })

  WAITING.forEach(({ name, key, keyOf, queryFnOf }) =>
    it(`${name} asks for nothing while it waits`, () => {
      const queries = ravenQueriesFor(recordingApi({ body: null }).api)
      expect(key).toEqual(keyOf(queries))
      expect(queryFnOf(queries)).toBe(skipToken)
    }),
  )
})
