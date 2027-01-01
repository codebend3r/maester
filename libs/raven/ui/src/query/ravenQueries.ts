import {
  infiniteQueryOptions,
  keepPreviousData,
  queryOptions,
  skipToken,
} from '@tanstack/react-query'
import {
  ADMIN_LOCK_STATES,
  FILMOGRAPHY_STATES,
  LISTING_PAGE,
  type ListingFilters,
  MEDIA_SORTS,
  MUSIC_PAGE,
  MUSIC_SORTS,
  type MusicListOptions,
  type ApiClient,
  type MatchItemType,
  type MatchSubject,
  type MediaSort,
  type MixKind,
  type MusicSort,
  type PlayHistoryPage,
  type PlayHistoryShow,
  type ShelfOrder,
  type StudioTitles,
  type TrackPage,
  type UpcomingPage,
  type TitleRequestAsk,
  type UpcomingShelf,
  type VideoFrames,
  type ViewingSession,
  asksServerForNext,
  narrowedBy,
  streamingPeopleIn,
} from '@raven/core'
import { LISTING_GC_MS } from '@/query/queryClient'
import { KEY_PREFIXES, KEY_ROOTS as R } from '@/query/keys'
import { playerQueriesFor } from '@/lib/playerQueries'

// How long Coming soon is taken as read: the server keeps TMDB's answer for hours.
const UPCOMING_STALE_MS = 30 * 60_000

// How long an artist's about is taken as read: the server keeps it a day.
const ARTIST_ABOUT_STALE_MS = 60 * 60_000

// How often a page that shows requests asks again where they stand: the server reads each arr as often.
const REQUESTS_REFETCH_MS = 30_000

// How often a playing video's frames are looked for while the server makes more, well inside the minute it goes on unasked.
const FRAMES_REFETCH_MS = 10_000

// And how often until the first of them are there, so a key held soon after Play has some to show.
const FRAMES_FIRST_REFETCH_MS = 2_000

// How long until a video's frames are looked for again; false once no more will come.
const framesRefetchOf = (frames: VideoFrames | undefined): number | false => {
  if (frames === undefined || frames.isDone) return false
  return frames.step === null ? FRAMES_FIRST_REFETCH_MS : FRAMES_REFETCH_MS
}

// What a history lists: what was watched by the library's own measure, or everything that played.
export const HISTORY_SHOWS = { watched: 'watched', all: 'all' } as const

export type HistoryShow = (typeof HISTORY_SHOWS)[keyof typeof HISTORY_SHOWS]

type Listing = {
  libraryId: number
  search: string
  sort: MediaSort
  seed: number
  // What it is narrowed to; left out by a client that offers no filters.
  filters?: ListingFilters
}

// A page of a listing, `LISTING_PAGE.size` entries from `offset`.
type ListingPage = Listing & { offset: number }

// What a listing's index is read by: a deal changes neither its count nor its strip.
type ListingIndexOf = Omit<Listing, 'seed'>

// What a listing can be narrowed by goes by what it lists, never its order.
type ListingFacetsOf = Omit<ListingIndexOf, 'sort'>

// One library's row on home, in one order.
type HomeRowKey = { libraryId: number; order: ShelfOrder }

// What sets a page of a listing apart from the listing's other pages, in its key.
const listingPageOf = ({ search, sort, seed, offset, filters }: ListingPage) => ({
  search,
  sort,
  seed,
  offset,
  ...narrowedBy(filters),
})

// Where the next page of songs starts: which of the libraries, and how far into it.
type SongsPage = { at: number; offset: number }

const FIRST_SONGS_PAGE: SongsPage = { at: 0, offset: 0 }

// A history's first page has no cursor before it.
const FIRST_HISTORY_PAGE: number | null = null

const FIRST_UPCOMING_PAGE: string | null = null

// The cursor of the Coming soon page after `last`; undefined after the last.
const nextUpcomingPage = (last: UpcomingPage): string | undefined => last.next ?? undefined

// The cursor of the page after `last`; undefined after the last page, which ends the list.
const nextHistoryPage = (last: PlayHistoryPage): number | undefined => last.next ?? undefined

// How long a person's page waits between asks while their filmography is on its way.
const FILMOGRAPHY_POLL_MS = 1_500

// A moment past when a lock on its way is due, so the server holds it by the time it is asked.
const PAST_DUE_MS = 250

// How often the Streams page asks who is streaming: often enough that Stop answers and a new stream shows within moments.
const LIVE_STREAMS_POLL_MS = 2000

// How often every other page asks how many people are streaming: a number in a corner, not a list being watched.
const STREAMING_PEOPLE_POLL_MS = 10_000

/**
 * What each query fetches from `api` and how long it keeps, paired with its
 * key once, so every page asking for the same thing asks the same way. A
 * page adds only what is its own: when to poll, whether it may run yet.
 */
export const ravenQueriesFor = (api: ApiClient) => {
  const playerQueries = playerQueriesFor(api)
  type RavenQueriesForHistoryQueryProps = {
    libraryId: number | null
    show: HistoryShow
    limit: number
  }
  type RavenQueriesForNextInSessionQueryProps = { id: number; session: ViewingSession }
  type RavenQueriesForNextEpisodeInLibraryQueryProps = {
    showId: number
    // The library the show's page was opened from; null for the next episode in any library.
    libraryId: number | null
  }

  // A null `studioKey` asks nothing: the studio is not known yet, or there is none.
  type RavenQueriesForStudioQueryProps = { studioKey: string | null; libraryId: number | null }
  type ReadStudioProps = { studioKey: string; libraryId: number | null }
  type RavenQueriesForItemImagesQueryProps = {
    id: number
    libraryId: number
    // A file on the split card whose poster is being chosen; left out for the title's own pictures.
    file?: number
  }
  type RavenQueriesForAlbumsQueryProps = {
    libraryId: number
    search: string
    sort: MusicSort
  } & Pick<MusicListOptions, 'order' | 'seed'>
  type RavenQueriesForArtistsQueryProps = { libraryId: number; search: string }
  type RavenQueriesForRecentAlbumsQueryProps = {
    libraryId: number
    limit: number
    // The order that makes an album recent: by when it was added, or by when it came out.
    sort: typeof MUSIC_SORTS.added | typeof MUSIC_SORTS.release
  }
  type RavenQueriesForSongsQueryProps = {
    libraryIds: readonly number[]
    search: string
    sort: MusicSort
    // Deals a random listing; a new seed deals it anew.
    seed?: number
  }
  type RavenQueriesForSongCountQueryProps = { libraryId: number; search: string }
  type RavenQueriesForAlbumMatchSearchQueryProps = { albumId: number; query: string }
  type RavenQueriesForAlbumMatchDiagnosisQueryProps = { albumId: number; isWanted: boolean }
  type RavenQueriesForEveryonesHistoryQueryProps = {
    accountId: string | null
    show: PlayHistoryShow
  }

  type RavenQueriesForMatchSearchQueryProps = {
    type: MatchItemType
    query: string
    year: number | null
    libraryId: number | null
    subject: MatchSubject | null
  }

  type SongsFromProps = RavenQueriesForSongsQueryProps & { from: SongsPage }

  /**
   * A page of songs from `from` on, with where it was read. A library that has none there is
   * passed over for the next one's first page, so a page is empty only at the end of the last
   * library, and a list asking near its end always gets rows or the end.
   */
  const songsFrom = async ({
    libraryIds,
    search,
    sort,
    seed,
    from: { at, offset },
  }: SongsFromProps): Promise<TrackPage & SongsPage> => {
    const libraryId = libraryIds[at]
    if (libraryId === undefined) throw new Error(`No music library at ${at}`)
    const page = await api.listTracks({
      libraryId,
      search,
      sort,
      seed,
      limit: MUSIC_PAGE.most,
      offset,
    })
    if (page.tracks.length > 0 || at + 1 >= libraryIds.length) return { ...page, at, offset }
    return songsFrom({ libraryIds, search, sort, seed, from: { at: at + 1, offset: 0 } })
  }

  const readStudio = ({ studioKey, libraryId }: ReadStudioProps): Promise<StudioTitles> =>
    libraryId === null
      ? api.getStudio(studioKey)
      : api.getLibraryStudio({ libraryId, key: studioKey })

  /**
   * A file's markers change only when its file does or a detector or an admin finds new ones, so
   * they are read once a session. An audiobook's chapters read the same entry.
   */
  const markersQuery = (id: number | null) =>
    queryOptions({
      queryKey: [...KEY_PREFIXES.media(id), R.markers],
      queryFn: id == null ? skipToken : () => api.getMarkers(id),
      staleTime: Infinity,
    })

  /**
   * The small frames of a video for a TV's film strip, which asking for has the server make: asked
   * again while more come, which also keeps the server at them. A server that has no such frames
   * answers an error, which is asked no second time.
   */
  const videoFramesQuery = (id: number | null) =>
    queryOptions({
      queryKey: [...KEY_PREFIXES.media(id), R.frames],
      queryFn: id == null ? skipToken : () => api.getVideoFrames(id),
      retry: false,
      refetchInterval: ({ state }) => framesRefetchOf(state.data),
    })

  // The account's playlists and every account's shared ones, most recently changed first.
  const playlistsQuery = queryOptions({
    queryKey: [...KEY_PREFIXES.playlists, R.list],
    queryFn: () => api.listPlaylists(),
  })

  return {
    // What is in progress and each library's newest arrivals, in one answer.
    homeQuery: queryOptions({
      queryKey: KEY_PREFIXES.home,
      queryFn: () => api.getHome(),
    }),

    librariesQuery: queryOptions({
      queryKey: KEY_PREFIXES.libraries,
      queryFn: () => api.listLibraries(),
    }),

    libraryQuery: (id: number | null) =>
      queryOptions({
        queryKey: KEY_PREFIXES.library(id),
        queryFn: id == null ? skipToken : () => api.getLibrary(id),
      }),

    mediaListQuery: (listing: Listing) =>
      queryOptions({
        queryKey: [
          ...KEY_PREFIXES.mediaLists(listing.libraryId),
          {
            search: listing.search,
            sort: listing.sort,
            seed: listing.seed,
            ...narrowedBy(listing.filters),
          },
        ],
        queryFn: () => api.listMedia(listing),
        gcTime: LISTING_GC_MS,
        placeholderData: keepPreviousData,
      }),

    // A page of a library's videos, `LISTING_PAGE.size` of them from `offset`.
    mediaPageQuery: (page: ListingPage) =>
      queryOptions({
        queryKey: [...KEY_PREFIXES.mediaPages(page.libraryId), listingPageOf(page)],
        queryFn: () => api.listMediaPage({ ...page, limit: LISTING_PAGE.size }),
        gcTime: LISTING_GC_MS,
      }),

    // A page of a TV library's shows, as `mediaPageQuery` is of videos.
    showPageQuery: (page: ListingPage) =>
      queryOptions({
        queryKey: [...KEY_PREFIXES.showPages(page.libraryId), listingPageOf(page)],
        queryFn: () => api.listShowPage({ ...page, limit: LISTING_PAGE.size }),
        gcTime: LISTING_GC_MS,
      }),

    // A page of a TV library's seasons, in the order its shows list in.
    seasonPageQuery: (page: ListingPage) =>
      queryOptions({
        queryKey: [...KEY_PREFIXES.seasonPages(page.libraryId), listingPageOf(page)],
        queryFn: () => api.listSeasonPage({ ...page, limit: LISTING_PAGE.size }),
        gcTime: LISTING_GC_MS,
      }),

    // How many videos a listing holds and its jump strip, each mark with where its first card is.
    mediaIndexQuery: (index: ListingIndexOf) =>
      queryOptions({
        queryKey: [
          ...KEY_PREFIXES.mediaLists(index.libraryId),
          R.index,
          { search: index.search, sort: index.sort, ...narrowedBy(index.filters) },
        ],
        queryFn: () => api.getMediaIndex(index),
        gcTime: LISTING_GC_MS,
        placeholderData: keepPreviousData,
      }),

    // A TV library's index, with the files no show was found for.
    showIndexQuery: (index: ListingIndexOf) =>
      queryOptions({
        queryKey: [
          ...KEY_PREFIXES.showIndexes(index.libraryId),
          { search: index.search, sort: index.sort, ...narrowedBy(index.filters) },
        ],
        queryFn: () => api.getShowIndex(index),
        gcTime: LISTING_GC_MS,
        placeholderData: keepPreviousData,
      }),

    /**
     * What a listing can be narrowed by, and how many titles each choice would list. A server
     * older than the filters answers an error, which is asked no second time.
     */
    listingFacetsQuery: ({ libraryId, search, filters }: ListingFacetsOf) =>
      queryOptions({
        queryKey: [
          ...KEY_PREFIXES.library(libraryId),
          R.filters,
          { search, ...narrowedBy(filters) },
        ],
        queryFn: () =>
          api.getListingFacets({ libraryId, search, sort: MEDIA_SORTS.title, filters }),
        gcTime: LISTING_GC_MS,
        placeholderData: keepPreviousData,
        retry: false,
      }),

    historyQuery: ({ libraryId, show, limit }: RavenQueriesForHistoryQueryProps) =>
      queryOptions({
        queryKey: [...KEY_PREFIXES.historyLists(libraryId), { show, limit }],
        queryFn:
          libraryId == null
            ? skipToken
            : () =>
                api.listHistory({ libraryId, limit, watchedOnly: show === HISTORY_SHOWS.watched }),
        placeholderData: keepPreviousData,
      }),

    // How much each tab holds; under the library's key, so whatever reads the libraries again reads it again too.
    libraryCountsQuery: (libraryId: number) =>
      queryOptions({
        queryKey: [...KEY_PREFIXES.library(libraryId), R.counts],
        queryFn: () => api.getLibraryCounts(libraryId),
      }),

    inProgressQuery: (libraryId: number) =>
      queryOptions({
        queryKey: [...KEY_PREFIXES.library(libraryId), R.inProgress],
        queryFn: () => api.listInProgress(libraryId),
      }),

    libraryFavouritesQuery: (libraryId: number) =>
      queryOptions({
        queryKey: [...KEY_PREFIXES.library(libraryId), R.favourites],
        queryFn: () => api.listLibraryFavourites(libraryId),
      }),

    libraryFavouriteTitlesQuery: (libraryId: number) =>
      queryOptions({
        queryKey: [...KEY_PREFIXES.favouriteTitles, libraryId],
        queryFn: () => api.listLibraryFavouriteTitles(libraryId),
      }),

    sagasQuery: (libraryId: number | null) =>
      queryOptions({
        queryKey: KEY_PREFIXES.sagas(libraryId),
        queryFn: libraryId == null ? skipToken : () => api.listSagas(libraryId),
      }),

    // The studios of a library, or of every library the caller may see.
    studiosQuery: (libraryId: number | null) =>
      queryOptions({
        queryKey: KEY_PREFIXES.studios(libraryId),
        queryFn: () => (libraryId === null ? api.listStudios() : api.listLibraryStudios(libraryId)),
      }),

    // One studio's titles, in a library or in every one the caller may see.
    studioQuery: ({ studioKey, libraryId }: RavenQueriesForStudioQueryProps) =>
      queryOptions({
        queryKey: [...KEY_PREFIXES.studios(libraryId), studioKey],
        queryFn: studioKey === null ? skipToken : () => readStudio({ studioKey, libraryId }),
      }),

    unmatchedQuery: (libraryId: number) =>
      queryOptions({
        queryKey: KEY_PREFIXES.unmatched(libraryId),
        queryFn: () => api.listUnmatched(libraryId),
      }),

    duplicatesQuery: (libraryId: number) =>
      queryOptions({
        queryKey: [...KEY_PREFIXES.library(libraryId), R.duplicates],
        queryFn: () => api.listDuplicates(libraryId),
      }),

    dolbyVisionQuery: (libraryId: number) =>
      queryOptions({
        queryKey: [...KEY_PREFIXES.library(libraryId), R.dolbyVision],
        queryFn: () => api.listDolbyVision(libraryId),
      }),

    favouritesQuery: queryOptions({
      queryKey: KEY_PREFIXES.favourites,
      queryFn: () => api.listFavourites(),
    }),

    favouriteTitlesQuery: queryOptions({
      queryKey: KEY_PREFIXES.favouriteTitles,
      queryFn: () => api.listFavouriteTitles(),
    }),

    // The titles home's hero takes turns with, read apart from the shelves.
    heroQuery: queryOptions({
      queryKey: KEY_PREFIXES.hero,
      queryFn: () => api.getHero(),
      gcTime: LISTING_GC_MS,
    }),

    // What is in progress on home, read on its own so the shelves below wait until they are in view.
    homeInProgressQuery: queryOptions({
      queryKey: [...KEY_PREFIXES.home, R.inProgress],
      queryFn: () => api.getHomeInProgress(),
      gcTime: LISTING_GC_MS,
    }),

    // One library's row on home in `order`, read once the row nears the screen.
    homeRowQuery: ({ libraryId, order }: HomeRowKey) =>
      queryOptions({
        queryKey: [...KEY_PREFIXES.homeRows, libraryId, order],
        queryFn: () => api.getHomeRow({ libraryId, order }),
        gcTime: LISTING_GC_MS,
      }),

    // The hero's lineup as the admin edits it, and how many titles it holds at most.
    heroCurationQuery: queryOptions({
      queryKey: KEY_PREFIXES.heroCuration,
      queryFn: () => api.getHeroCuration(),
    }),

    // The movies, shows and albums a search on Curate finds to add to the hero; nothing for a blank one.
    heroCandidatesQuery: (query: string) =>
      queryOptions({
        queryKey: [R.hero, R.candidates, query],
        queryFn: query === '' ? skipToken : () => api.searchHeroCandidates(query),
        placeholderData: keepPreviousData,
      }),

    // What is coming soon, which the server reads from TMDB a few times a day at most.
    upcomingQuery: queryOptions({
      queryKey: KEY_PREFIXES.upcoming,
      queryFn: () => api.getUpcoming(),
      staleTime: UPCOMING_STALE_MS,
    }),

    // One upcoming movie or show as TMDB describes it; kept as long as the shelves.
    upcomingDetailsQuery: (title: TitleRequestAsk) =>
      queryOptions({
        queryKey: [...KEY_PREFIXES.upcoming, title.type, title.tmdbId],
        queryFn: () => api.getUpcomingDetails(title),
        staleTime: UPCOMING_STALE_MS,
      }),

    // Every request and where it stands, asked again while a page shows it.
    requestsQuery: queryOptions({
      queryKey: KEY_PREFIXES.requests,
      queryFn: () => api.listRequests(),
      refetchInterval: REQUESTS_REFETCH_MS,
    }),

    // Every account's requests and whose each was, for the owner, asked again while a page shows them.
    everyonesRequestsQuery: queryOptions({
      queryKey: [...KEY_PREFIXES.requests, R.everyone],
      queryFn: () => api.listEveryonesRequests(),
      refetchInterval: REQUESTS_REFETCH_MS,
    }),

    // Whether one title's Sonarr or Radarr holds it already, and where it stands there.
    requestHoldingQuery: (title: TitleRequestAsk) =>
      queryOptions({
        queryKey: [...KEY_PREFIXES.requests, title.type, title.tmdbId],
        queryFn: () => api.getRequestHolding(title),
        refetchInterval: REQUESTS_REFETCH_MS,
      }),

    // The account's request cart in request order, and its budget.
    requestCartQuery: queryOptions({
      queryKey: KEY_PREFIXES.requestCart,
      queryFn: () => api.getRequestCart(),
    }),

    // The default budget and each member's own, for the owner; asks nothing for anyone else.
    requestLimitsQuery: (canManage: boolean) =>
      queryOptions({
        queryKey: KEY_PREFIXES.requestLimits,
        queryFn: canManage ? () => api.getRequestLimits() : skipToken,
      }),

    // One Coming soon shelf, a page at a time, the most popular first; kept as long as the shelves.
    upcomingShelfQuery: (shelf: UpcomingShelf) =>
      infiniteQueryOptions({
        queryKey: [...KEY_PREFIXES.upcoming, shelf],
        queryFn: ({ pageParam }) => api.getUpcomingShelf({ shelf, after: pageParam }),
        initialPageParam: FIRST_UPCOMING_PAGE,
        getNextPageParam: nextUpcomingPage,
        staleTime: UPCOMING_STALE_MS,
      }),

    // Every movie and show a search finds, in a library or not; a blank one asks for nothing.
    upcomingSearchQuery: (query: string) =>
      queryOptions({
        queryKey: [...KEY_PREFIXES.upcoming, R.search, query],
        queryFn: query === '' ? skipToken : () => api.searchUpcoming(query),
        placeholderData: keepPreviousData,
        staleTime: UPCOMING_STALE_MS,
      }),

    // What a search from home finds in every library; a blank one asks for nothing.
    homeSearchQuery: (query: string) =>
      queryOptions({
        queryKey: [...KEY_PREFIXES.homeSearches, query],
        queryFn: query === '' ? skipToken : () => api.searchHome(query),
        placeholderData: keepPreviousData,
      }),

    // Whom a search from home finds by name, with the titles they act in, direct or produce; a blank one asks for nothing.
    peopleSearchQuery: (query: string) =>
      queryOptions({
        queryKey: [...KEY_PREFIXES.peopleSearches, query],
        queryFn: query === '' ? skipToken : () => api.searchPeople(query),
        placeholderData: keepPreviousData,
      }),

    mediaQuery: (id: number | null) =>
      queryOptions({
        queryKey: KEY_PREFIXES.media(id),
        queryFn: id == null ? skipToken : () => api.getMedia(id),
      }),

    // What plays after a video in its session; a session whose next is not the server's asks nothing.
    nextInSessionQuery: ({ id, session }: RavenQueriesForNextInSessionQueryProps) =>
      queryOptions({
        queryKey: [...KEY_PREFIXES.media(id), R.next, session],
        queryFn: asksServerForNext(session) ? () => api.nextInSession({ id, session }) : skipToken,
      }),

    markersQuery,

    videoFramesQuery,

    // A file's tracks only change when the file does, and the scan stores them.
    tracksQuery: playerQueries.tracks,

    // The server probes a file for each answer, so a stream's card asks once, when it opens.
    mediaStreamsQuery: playerQueries.streams,

    // Where a file lives is read fresh each time its menu shows it.
    mediaLocationQuery: (id: number) =>
      queryOptions({
        queryKey: [...KEY_PREFIXES.media(id), R.location],
        queryFn: () => api.getMediaLocation(id),
        staleTime: 0,
      }),

    itemQuery: (id: number | null) =>
      queryOptions({
        queryKey: KEY_PREFIXES.item(id),
        queryFn: id == null ? skipToken : () => api.getItem(id),
      }),

    itemImagesQuery: ({ id, libraryId, file }: RavenQueriesForItemImagesQueryProps) =>
      queryOptions({
        queryKey: [...KEY_PREFIXES.itemImages(id), libraryId, ...(file == null ? [] : [file])],
        queryFn: () => api.getItemImages({ id, libraryId, file }),
      }),

    itemMetadataQuery: (id: number) =>
      queryOptions({
        queryKey: KEY_PREFIXES.itemMetadata(id),
        queryFn: () => api.getItemMetadata(id),
      }),

    nextEpisodeQuery: (showId: number) =>
      queryOptions({
        queryKey: [...KEY_PREFIXES.item(showId), R.next],
        queryFn: () => api.nextEpisode({ id: showId }),
      }),

    /**
     * A show's next episode among one library's files, so a show opened from
     * that library plays its own; with none named, the same query as
     * `nextEpisodeQuery`.
     */
    nextEpisodeInLibraryQuery: ({
      showId,
      libraryId,
    }: RavenQueriesForNextEpisodeInLibraryQueryProps) =>
      queryOptions({
        queryKey: [...KEY_PREFIXES.item(showId), R.next, ...(libraryId == null ? [] : [libraryId])],
        queryFn: () => api.nextEpisode({ id: showId, libraryId }),
      }),

    /**
     * A person, asked for again while the server says their filmography is
     * `pending`, which is also its answer when its line of lookups is full.
     * An ask can take the server 2.5 s to answer. A tick that comes round
     * mid-flight gets the fetch already going rather than a second one, and
     * the interval starts over once it settles, so asks never overlap.
     */
    personQuery: (id: number | null) =>
      queryOptions({
        queryKey: [R.people, id],
        queryFn: id == null ? skipToken : () => api.getPerson(id),
        refetchInterval: (query) =>
          (query.state.data?.filmography.state ?? null) === FILMOGRAPHY_STATES.pending
            ? FILMOGRAPHY_POLL_MS
            : false,
      }),

    albumsQuery: ({ libraryId, ...listing }: RavenQueriesForAlbumsQueryProps) =>
      queryOptions({
        queryKey: [...KEY_PREFIXES.library(libraryId), R.albums, listing],
        queryFn: () => api.listAlbums({ libraryId, ...listing }),
        placeholderData: keepPreviousData,
        gcTime: LISTING_GC_MS,
      }),

    artistsQuery: ({ libraryId, search }: RavenQueriesForArtistsQueryProps) =>
      queryOptions({
        queryKey: [...KEY_PREFIXES.library(libraryId), R.artists, { search }],
        queryFn: () => api.listArtists({ libraryId, search }),
        placeholderData: keepPreviousData,
        gcTime: LISTING_GC_MS,
      }),

    // A music library's newest albums, newest first.
    recentAlbumsQuery: ({ libraryId, limit, sort }: RavenQueriesForRecentAlbumsQueryProps) =>
      queryOptions({
        queryKey: [...KEY_PREFIXES.library(libraryId), R.albums, R.recent, { limit, sort }],
        queryFn: () => api.listAlbums({ libraryId, sort, limit }),
        // A server from before albums honoured `limit` lists every album, so the newest are kept here too.
        select: (albums) => albums.slice(0, limit),
      }),

    /**
     * The tracks of `libraryIds` as one list, `MUSIC_PAGE.most` a page: each library's to its
     * end, then the next library's from its start. None asks for nothing.
     */
    songsQuery: ({ libraryIds, search, sort, seed }: RavenQueriesForSongsQueryProps) =>
      infiniteQueryOptions({
        queryKey: [...KEY_PREFIXES.music, R.songs, { libraryIds, search, sort, seed }],
        queryFn:
          libraryIds.length === 0
            ? skipToken
            : ({ pageParam }) => songsFrom({ libraryIds, search, sort, seed, from: pageParam }),
        initialPageParam: FIRST_SONGS_PAGE,
        getNextPageParam: (last): SongsPage | null => {
          const next = last.offset + last.tracks.length
          if (last.tracks.length > 0 && next < last.total) return { at: last.at, offset: next }
          return last.at + 1 < libraryIds.length ? { at: last.at + 1, offset: 0 } : null
        },
        gcTime: LISTING_GC_MS,
      }),

    // How many tracks a music library holds that `search` finds: the listing's total, from a page of one.
    songCountQuery: ({ libraryId, search }: RavenQueriesForSongCountQueryProps) =>
      queryOptions({
        queryKey: [...KEY_PREFIXES.music, R.songs, R.count, { libraryId, search }],
        queryFn: () => api.listTracks({ libraryId, search, limit: 1 }),
        select: (page) => page.total,
        gcTime: LISTING_GC_MS,
      }),

    // The account's own play history, a page at a time, newest first; read afresh whenever it shows.
    playHistoryQuery: (show: PlayHistoryShow) =>
      infiniteQueryOptions({
        queryKey: [R.playHistory, R.own, show],
        queryFn: ({ pageParam }) => api.listPlayHistory({ before: pageParam, show }),
        initialPageParam: FIRST_HISTORY_PAGE,
        getNextPageParam: nextHistoryPage,
        staleTime: 0,
      }),

    // Everyone's play history, or one account's, for the owner; read afresh whenever it shows.
    everyonesHistoryQuery: ({ accountId, show }: RavenQueriesForEveryonesHistoryQueryProps) =>
      infiniteQueryOptions({
        queryKey: [R.playHistory, R.everyone, accountId, show],
        queryFn: ({ pageParam }) =>
          api.listEveryonesHistory({ accountId, before: pageParam, show }),
        initialPageParam: FIRST_HISTORY_PAGE,
        getNextPageParam: nextHistoryPage,
        staleTime: 0,
      }),

    // The account's mixes for today; each holds the same tracks all day.
    mixesQuery: queryOptions({
      queryKey: [...KEY_PREFIXES.music, R.mixes],
      queryFn: () => api.listMixes(),
    }),

    mixQuery: (id: MixKind | null) =>
      queryOptions({
        queryKey: [...KEY_PREFIXES.music, R.mixes, id],
        queryFn: id == null ? skipToken : () => api.getMix(id),
      }),

    // The albums the account played last, and the albums added last.
    recentMusicQuery: queryOptions({
      queryKey: [...KEY_PREFIXES.music, R.recent],
      queryFn: () => api.getRecentAlbums(),
    }),

    albumQuery: (id: number | null) =>
      queryOptions({
        queryKey: [...KEY_PREFIXES.music, R.albums, id],
        queryFn: id == null ? skipToken : () => api.getAlbum(id),
      }),

    // The pictures an owner may set as an album's cover, the one worn and the best automatic one.
    albumCoversQuery: (id: number) =>
      queryOptions({
        queryKey: [...KEY_PREFIXES.music, R.albums, id, R.covers],
        queryFn: () => api.listAlbumCovers(id),
      }),

    artistQuery: (id: number | null) =>
      queryOptions({
        queryKey: [...KEY_PREFIXES.music, R.artists, id],
        queryFn: id == null ? skipToken : () => api.getArtist(id),
      }),

    // Who the artist is: a short bio, their birth name and day, and their awards.
    artistAboutQuery: (id: number) =>
      queryOptions({
        queryKey: [...KEY_PREFIXES.music, R.artists, id, R.about],
        queryFn: () => api.getArtistAbout(id),
        staleTime: ARTIST_ABOUT_STALE_MS,
      }),

    // The pictures an owner may set behind an artist's name, and the one worn.
    artistBackgroundsQuery: (id: number) =>
      queryOptions({
        queryKey: [...KEY_PREFIXES.music, R.artists, id, R.backgrounds],
        queryFn: () => api.listArtistBackgrounds(id),
      }),

    // The account's favourite albums, across every library it may see.
    favouriteAlbumsQuery: queryOptions({
      queryKey: [...KEY_PREFIXES.favourites, R.albums],
      queryFn: () => api.listFavouriteAlbums(),
    }),

    // The account's favourite artists.
    favouriteArtistsQuery: queryOptions({
      queryKey: [...KEY_PREFIXES.favourites, R.artists],
      queryFn: () => api.listFavouriteArtists(),
    }),

    playlistsQuery,

    /**
     * Only the account's own playlists, the ones it may add to; under the
     * same key as `playlistsQuery`, so they share the cache and its invalidations.
     */
    ownPlaylistsQuery: queryOptions({
      ...playlistsQuery,
      select: (list) => list.filter(({ isOwn }) => isOwn),
    }),

    playlistQuery: (id: number | null) =>
      queryOptions({
        queryKey: [...KEY_PREFIXES.playlists, id],
        queryFn: id == null ? skipToken : () => api.getPlaylist(id),
      }),

    // Each scrobbling service, whether this server offers it, and the account's name there once linked.
    scrobblingQuery: queryOptions({
      queryKey: [R.scrobbling],
      queryFn: () => api.getScrobbling(),
    }),

    // A track's lyrics change only when its file or LRCLIB does, so they are read once a session.
    lyricsQuery: (id: number | null) =>
      queryOptions({
        queryKey: [...KEY_PREFIXES.music, R.tracks, id, R.lyrics],
        queryFn: id == null ? skipToken : () => api.getLyrics(id),
        staleTime: Infinity,
      }),

    /**
     * An audiobook's chapters, from the file's markers as the player reads
     * them; its intro is never asked for, since a chapter named like an
     * opening is still a chapter of the book.
     */
    chaptersQuery: (id: number | null) =>
      queryOptions({ ...markersQuery(id), select: (markers) => markers.chapters }),

    // Why an album is unmatched, asked only while `isWanted`, since it searches MusicBrainz and asks Claude.
    albumMatchDiagnosisQuery: ({
      albumId,
      isWanted,
    }: RavenQueriesForAlbumMatchDiagnosisQueryProps) =>
      queryOptions({
        queryKey: [...KEY_PREFIXES.music, R.albums, albumId, R.diagnosis],
        queryFn: isWanted ? () => api.getAlbumMatchDiagnosis(albumId) : skipToken,
        staleTime: Infinity,
        retry: false,
      }),

    // MusicBrainz's releases for an album's Fix match; `query` '' searches by the album's own name.
    albumMatchSearchQuery: ({ albumId, query }: RavenQueriesForAlbumMatchSearchQueryProps) =>
      queryOptions({
        queryKey: [...KEY_PREFIXES.music, R.albums, albumId, R.match, query],
        queryFn: () => api.searchAlbumMatches({ albumId, query: query === '' ? undefined : query }),
        staleTime: Infinity,
        retry: false,
      }),

    // A search for Fix match, scored against `subject` and best first; an empty title asks for nothing.
    matchSearchQuery: ({
      type,
      query,
      year,
      libraryId,
      subject,
    }: RavenQueriesForMatchSearchQueryProps) =>
      queryOptions({
        queryKey: [
          R.match,
          type,
          query,
          year,
          libraryId,
          subject?.kind ?? null,
          subject?.id ?? null,
        ],
        queryFn:
          query === ''
            ? skipToken
            : () => api.searchMatches({ type, query, year, libraryId, subject }),
        staleTime: 5 * 60_000,
      }),

    browseQuery: (path: string | null) =>
      queryOptions({
        queryKey: [R.browse, path],
        queryFn: () => api.browse(path ?? undefined),
      }),

    lockQuery: queryOptions({ queryKey: [R.lock], queryFn: () => api.getLock() }),

    // Read again once a lock on its way holds, so every page can follow it.
    adminLockQuery: queryOptions({
      queryKey: [R.admin],
      queryFn: () => api.getAdminLock(),
      staleTime: 60_000,
      refetchInterval: (query) => {
        const lock = query.state.data
        if (lock === undefined || lock.state !== ADMIN_LOCK_STATES.turningOn) return false
        return lock.remainingMs + PAST_DUE_MS
      },
    }),

    // Who is streaming right now. Admin only, so a page asks only while the admin lock is off.
    liveStreamsQuery: queryOptions({
      queryKey: [R.streams],
      queryFn: () => api.listLiveStreams(),
      refetchInterval: LIVE_STREAMS_POLL_MS,
    }),

    /**
     * How many people are streaming, for the indicator and the badge every page shows: the
     * Streams page's own answer, under its key, read less often. Admin only, as that is.
     */
    streamingPeopleQuery: queryOptions({
      queryKey: [R.streams],
      queryFn: () => api.listLiveStreams(),
      select: streamingPeopleIn,
      staleTime: STREAMING_PEOPLE_POLL_MS,
      refetchInterval: STREAMING_PEOPLE_POLL_MS,
    }),

    // Every bug report, newest first. Admin only, so a page asks only while the viewer may manage.
    bugReportsQuery: queryOptions({
      queryKey: [R.reports],
      queryFn: () => api.listBugReports(),
    }),

    // The account's notifications, newest first: its own and no one else's.
    notificationsQuery: queryOptions({
      queryKey: KEY_PREFIXES.notifications,
      queryFn: () => api.listNotifications(),
    }),

    metadataHealthQuery: queryOptions({
      queryKey: [R.health, R.metadata],
      queryFn: () => api.getMetadataHealth(),
      staleTime: 60_000,
    }),

    playbackSettingsQuery: playerQueries.playbackSettings,

    displaySettingsQuery: queryOptions({
      queryKey: [R.settings, R.display],
      queryFn: () => api.getDisplaySettings(),
      staleTime: 60_000,
    }),

    // Whether accounts are on: the server's setting, which only a restart changes, so one read serves the visit.
    authConfigQuery: queryOptions({
      queryKey: KEY_PREFIXES.authConfig,
      queryFn: () => api.getAuthConfig(),
      staleTime: Infinity,
    }),

    /**
     * Who the signed-in user is. Keyed by user id so another account never reads
     * this one's answer, and never retried: a refusal is the answer.
     */
    accountQuery: (userId: string | null) =>
      queryOptions({
        queryKey: [...KEY_PREFIXES.auth, R.account, userId],
        queryFn: userId === null ? skipToken : () => api.getMe(),
        retry: false,
      }),

    // Who is signed in, for a host that keeps no account id to key `accountQuery` by; never retried.
    meQuery: queryOptions({
      queryKey: [...KEY_PREFIXES.auth, R.me],
      queryFn: () => api.getMe(),
      retry: false,
    }),

    /**
     * Every account on this Raven, as the owner `userId` sees it; a null
     * `userId` (anyone but the owner) asks for nothing. Keyed by the owner
     * asking, so another account never reads this list, and never retried:
     * a refusal is the answer.
     */
    membersQuery: (userId: string | null) =>
      queryOptions({
        queryKey: [...KEY_PREFIXES.auth, R.members, userId],
        queryFn: userId === null ? skipToken : () => api.listMembers(),
        retry: false,
      }),
  }
}

export type RavenQueries = ReturnType<typeof ravenQueriesFor>
