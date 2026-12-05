import { QueryClient, type QueryFilters, type QueryKey } from '@tanstack/react-query'
import {
  type MatchItemType,
  type MatchSubject,
  type MediaSort,
  type MusicListOptions,
  type MusicSort,
  type MixKind,
  type PlayHistoryShow,
  type ShelfOrder,
  type TitleRequestAsk,
  type UpcomingShelf,
  type ViewingSession,
  ApiError,
} from '@raven/core'
import { playerQueryKeys } from '@/lib/playerQueryKeys'

// One library's row on home, in one order.
export type HomeRowKey = { libraryId: number; order: ShelfOrder }

/**
 * How long a library's listing, or Home's shelves, stays cached once nothing
 * shows it, so going back to either draws its cards at once instead of from
 * a blank page.
 */
export const LISTING_GC_MS = 30 * 60_000

export const createQueryClient = (): QueryClient =>
  new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        refetchOnWindowFocus: true,
        // A 404 will not fix itself; anything else gets one more try.
        retry: (failures, error) =>
          !(error instanceof ApiError && error.status === 404) && failures < 1,
      },
    },
  })

type QueryKeysMediaProps = {
  libraryId: number
  search: string
  sort: MediaSort
  seed: number
}

// A page of a library's listing: its search, sort and deal, and how many entries come before it.
type QueryKeysListingPageProps = QueryKeysMediaProps & { offset: number }

// A library's listing index: its search and sort, which a deal does not change.
type QueryKeysListingIndexProps = Omit<QueryKeysMediaProps, 'seed'>

/**
 * What a library's listing holds beside the whole list, under the list's own
 * prefix so whatever reads the listing again reads these again too.
 */
const LISTING_PARTS = { page: 'page', index: 'index' } as const

const isListingPart = (part: unknown): boolean =>
  Object.values(LISTING_PARTS).some((listed) => listed === part)

/**
 * The whole listings under a library's listing prefix (`queryKeys.mediaLists`
 * or `queryKeys.showLists`), not their pages or index, which hold another shape.
 */
export const wholeListings = (queryKey: QueryKey): QueryFilters => ({
  queryKey,
  predicate: (query) => !isListingPart(query.queryKey[queryKey.length]),
})

type QueryKeysMusicListProps = { libraryId: number; search: string; sort: string } & Pick<
  MusicListOptions,
  'order' | 'seed'
>

type QueryKeysArtistsProps = { libraryId: number; search: string }

type QueryKeysRecentAlbumsProps = { libraryId: number; limit: number; sort: MusicSort }

type QueryKeysSongsProps = {
  libraryIds: readonly number[]
  search: string
  sort: string
  // A random listing's seed, so a new deal reads anew.
  seed?: number
}

type QueryKeysSongCountProps = { libraryId: number; search: string }

type QueryKeysAlbumMatchSearchProps = { albumId: number; query: string }

type QueryKeysEveryonesHistoryProps = { accountId: string | null; show: PlayHistoryShow }

type QueryKeysNextInSessionProps = { id: number; session: ViewingSession }

type QueryKeysShowsProps = {
  libraryId: number
  search: string
  sort: MediaSort
  seed: number
}

type QueryKeysHistoryProps = {
  libraryId: number | null
  show: string
  limit: number
}

type QueryKeysMatchSearchProps = {
  type: MatchItemType
  query: string
  year: number | null
  libraryId: number | null
  subject: MatchSubject | null
}

type QueryKeysItemImagesInProps = { id: number; libraryId: number }

// The prefix of every key the account's own database rows are cached under.
const ACCOUNT_DATA_KEY = 'account-data'

// What each of the account's own queries holds, under `ACCOUNT_DATA_KEY`.
const ACCOUNT_DATA_PARTS = {
  servers: 'servers',
  serverNames: 'server-names',
  preferences: 'preferences',
  profile: 'profile',
  pins: 'pins',
  pinsCustom: 'custom',
  serverLibraries: 'server-libraries',
} as const

/**
 * Every cache key, in one place. An id may be null for a query that waits on
 * it (`skipToken`); the key still names what it would hold.
 */
export const queryKeys = {
  ...playerQueryKeys,
  // Everything the sign-in gate reads, one prefix to ask again together.
  auth: ['auth'],
  authConfig: ['auth', 'config'],
  account: (userId: string | null) => ['auth', 'account', userId],
  // Every account on this raven, as the owner who asked for them sees it.
  members: (userId: string | null) => ['auth', 'members', userId],
  // The account's own rows in its Supabase database, which stay as they are when the app changes server.
  accountData: [ACCOUNT_DATA_KEY],
  // The account's extra servers, beside the home one.
  accountServers: (userId: string | null) => [ACCOUNT_DATA_KEY, ACCOUNT_DATA_PARTS.servers, userId],
  // The names the account gave servers it keeps no row for: its home one.
  serverNames: (userId: string | null) => [
    ACCOUNT_DATA_KEY,
    ACCOUNT_DATA_PARTS.serverNames,
    userId,
  ],
  // The account's choices that follow it to every app.
  accountPreferences: (userId: string | null) => [
    ACCOUNT_DATA_KEY,
    ACCOUNT_DATA_PARTS.preferences,
    userId,
  ],
  // The account's own username and picture.
  profile: (userId: string | null) => [ACCOUNT_DATA_KEY, ACCOUNT_DATA_PARTS.profile, userId],
  // The prefix the account's pins share, whoever is signed in.
  accountPins: [ACCOUNT_DATA_KEY, ACCOUNT_DATA_PARTS.pins],
  // The libraries the account pinned, on every server.
  libraryPins: (userId: string | null) => [ACCOUNT_DATA_KEY, ACCOUNT_DATA_PARTS.pins, userId],
  // Whether the account keeps pins of its own, or follows the owner's.
  pinsCustom: (userId: string | null) => [
    ACCOUNT_DATA_KEY,
    ACCOUNT_DATA_PARTS.pins,
    ACCOUNT_DATA_PARTS.pinsCustom,
    userId,
  ],
  // Another server's libraries, read for the pins the account keeps on it.
  serverLibraries: (serverId: string) => [
    ACCOUNT_DATA_KEY,
    ACCOUNT_DATA_PARTS.serverLibraries,
    serverId,
  ],
  libraries: ['libraries'],
  library: (id: number | null) => ['libraries', id],
  media: ({ libraryId, search, sort, seed }: QueryKeysMediaProps) => [
    'libraries',
    libraryId,
    'media',
    { search, sort, seed },
  ],
  // The prefix every media list of a library shares, whatever its search and sort.
  mediaLists: (libraryId: number) => ['libraries', libraryId, 'media'],
  shows: ({ libraryId, search, sort, seed }: QueryKeysShowsProps) => [
    'libraries',
    libraryId,
    'shows',
    { search, sort, seed },
  ],
  // The prefix a library's show listings share.
  showLists: (libraryId: number) => ['libraries', libraryId, 'shows'],
  // The prefix every page of a library's videos shares, under its listings.
  mediaPages: (libraryId: number) => ['libraries', libraryId, 'media', LISTING_PARTS.page],
  mediaPage: ({ libraryId, search, sort, seed, offset }: QueryKeysListingPageProps) => [
    'libraries',
    libraryId,
    'media',
    LISTING_PARTS.page,
    { search, sort, seed, offset },
  ],
  // How many videos a listing holds and its jump strip, under its listings.
  mediaIndex: ({ libraryId, search, sort }: QueryKeysListingIndexProps) => [
    'libraries',
    libraryId,
    'media',
    LISTING_PARTS.index,
    { search, sort },
  ],
  // The prefix every page of a library's shows shares, under its show listings.
  showPages: (libraryId: number) => ['libraries', libraryId, 'shows', LISTING_PARTS.page],
  showPage: ({ libraryId, search, sort, seed, offset }: QueryKeysListingPageProps) => [
    'libraries',
    libraryId,
    'shows',
    LISTING_PARTS.page,
    { search, sort, seed, offset },
  ],
  // The prefix a library's show indexes share, which hold the files no show was found for.
  showIndexes: (libraryId: number) => ['libraries', libraryId, 'shows', LISTING_PARTS.index],
  showIndex: ({ libraryId, search, sort }: QueryKeysListingIndexProps) => [
    'libraries',
    libraryId,
    'shows',
    LISTING_PARTS.index,
    { search, sort },
  ],
  // Every video's own queries: the item, its tracks, subtitles and location.
  allMedia: ['media'],
  mediaItem: (id: number | null) => ['media', id],
  // A video's intro, credits and chapters, for the player.
  markers: (id: number | null) => ['media', id, 'markers'],
  // Where a video's file lives, for its menu.
  mediaLocation: (id: number) => ['media', id, 'location'],
  // What plays after a video in a session, under the video's key so reading it again reads this again too.
  nextInSession: ({ id, session }: QueryKeysNextInSessionProps) => ['media', id, 'next', session],
  favourites: ['favourites'],
  // The account's binge list, under every host's own account suffix.
  bingeState: ['binge-state'],
  favouriteTitles: ['favourites', 'titles'],
  // One library's favourite shows and seasons, under the titles so one edit and one refetch reach every list.
  libraryFavouriteTitles: (libraryId: number) => ['favourites', 'titles', libraryId],
  // The account's favourite albums and artists, under the favourites so whatever reads them again reads these too.
  favouriteAlbums: ['favourites', 'albums'],
  favouriteArtists: ['favourites', 'artists'],
  // What is in progress and each pinned library's newest arrivals.
  home: ['home'],
  // A search from home, under home's key so whatever reads home again reads it again too.
  homeSearch: (query: string) => ['home', 'search', query],
  homeSearches: ['home', 'search'],
  // The hero's titles, under home's key so whatever reads home again reads them again too.
  hero: ['home', 'hero'],
  // What is in progress, read apart from the shelves, under home's key.
  homeInProgress: ['home', 'in-progress'],
  // Every library's row on home, whichever order each is in.
  homeRows: ['home', 'rows'],
  // One library's row on home in one order, under home's key.
  homeRow: ({ libraryId, order }: HomeRowKey) => ['home', 'rows', libraryId, order],
  // The admin's lineup for the hero, or the newest releases it stands in for.
  heroCuration: ['hero', 'curation'],
  // The titles a search on Curate found to add to the hero.
  heroCandidates: (query: string) => ['hero', 'candidates', query] as const,
  // What TMDB says is coming soon.
  upcoming: ['upcoming'],
  // One Coming soon shelf a page at a time, under Coming soon's key.
  upcomingShelf: (shelf: UpcomingShelf) => ['upcoming', shelf],
  // What a search of upcoming titles found, under Coming soon's key.
  upcomingSearch: (query: string) => ['upcoming', 'search', query],
  // One upcoming title's own page, under Coming soon's key.
  upcomingTitle: ({ type, tmdbId }: TitleRequestAsk) => ['upcoming', type, tmdbId],
  // Coming soon's requests, and the account's budget.
  requests: ['requests'],
  // Every account's requests, for the owner, under the requests' key so a new request reads them again.
  everyonesRequests: ['requests', 'everyone'],
  // Whether one title's arr holds it already, under the requests' key so a new request reads it again.
  requestHolding: ({ type, tmdbId }: TitleRequestAsk) => ['requests', type, tmdbId],
  history: ({ libraryId, show, limit }: QueryKeysHistoryProps) => [
    'libraries',
    libraryId,
    'history',
    { show, limit },
  ],
  // The account's own play history, as one list of pages.
  playHistory: (show: PlayHistoryShow) => ['play-history', 'own', show],
  // Everyone's play history for the owner, or one account's.
  everyonesHistory: ({ accountId, show }: QueryKeysEveryonesHistoryProps) => [
    'play-history',
    'everyone',
    accountId,
    show,
  ],
  // The prefix every history of a library, or of all of them, shares.
  historyLists: (libraryId: number | null) => ['libraries', libraryId, 'history'],
  // How much each of a library's tabs holds, under the library's key so whatever reads the libraries again reads it again too.
  libraryCounts: (libraryId: number) => ['libraries', libraryId, 'counts'],
  // A library's tabs beside its listing: in progress, favourites, sagas, files not matched.
  inProgress: (libraryId: number) => ['libraries', libraryId, 'in-progress'],
  libraryFavourites: (libraryId: number) => ['libraries', libraryId, 'favourites'],
  sagas: (libraryId: number | null) => ['libraries', libraryId, 'sagas'],
  unmatched: (libraryId: number) => ['libraries', libraryId, 'unmatched'],
  duplicates: (libraryId: number) => ['libraries', libraryId, 'duplicates'],
  dolbyVisionOnly: (libraryId: number) => ['libraries', libraryId, 'dolby-vision'],
  browse: (path: string | null) => ['browse', path],
  // Every item page shares this prefix, so a match or refresh refetches them all.
  items: ['items'],
  item: (id: number | null) => ['items', id],
  // Edit images: what an item could show, in every library.
  itemImages: (id: number) => ['items', id, 'images'],
  // Edit images: what an item could show in `libraryId`, the one shown there marked.
  itemImagesIn: ({ id, libraryId }: QueryKeysItemImagesInProps) => [
    'items',
    id,
    'images',
    libraryId,
  ],
  // Edit metadata: what the page shows against what TMDB says.
  itemMetadata: (id: number) => ['items', id, 'metadata'],
  // Whether locked libraries can be opened, and are, in this browser.
  lock: ['lock'],
  // Whether the admin lock holds in this browser.
  adminLock: ['admin'],
  // What the server is streaming to whom right now, for the admin.
  liveStreams: ['streams'],
  // What viewers reported from the player, for the admin.
  bugReports: ['reports'],
  // The account's own notifications: every toast its screens showed.
  notifications: ['notifications'],
  displaySettings: ['settings', 'display'],
  // Remote Access's settings and what the outside check found, for the owner.
  remoteAccess: ['remote-access'],
  nextEpisode: (showId: number) => ['items', showId, 'next'],
  person: (id: number | null) => ['people', id],
  // A music library's albums, artists and tracks, under the library so a library event reads them again.
  albums: ({ libraryId, ...options }: QueryKeysMusicListProps) => [
    'libraries',
    libraryId,
    'albums',
    options,
  ],
  artists: ({ libraryId, search }: QueryKeysArtistsProps) => [
    'libraries',
    libraryId,
    'artists',
    { search },
  ],
  // A music library's newest albums by `sort`, `limit` of them.
  recentAlbums: ({ libraryId, limit, sort }: QueryKeysRecentAlbumsProps) => [
    'libraries',
    libraryId,
    'albums',
    'recent',
    { limit, sort },
  ],
  // Every album's and artist's page: one prefix a match or a scan reads again.
  music: ['music'],
  // The tracks of several music libraries, one after another: under the music, since a scan of any of them reads it again.
  songs: ({ libraryIds, search, sort, seed }: QueryKeysSongsProps) => [
    'music',
    'songs',
    { libraryIds, search, sort, seed },
  ],
  // How many tracks a music library holds that `search` finds, under the music like the songs.
  songCount: ({ libraryId, search }: QueryKeysSongCountProps) => [
    'music',
    'songs',
    'count',
    { libraryId, search },
  ],
  // The account's mixes for today, and each one's tracks, under the music so a scan reads them again.
  mixes: ['music', 'mixes'],
  mix: (id: MixKind | null) => ['music', 'mixes', id],
  // The albums the account played last and those added last, for the music mode's Home.
  recentMusic: ['music', 'recent'],
  album: (id: number | null) => ['music', 'albums', id],
  artist: (id: number | null) => ['music', 'artists', id],
  // Who an artist is, under their page's key.
  artistAbout: (id: number) => ['music', 'artists', id, 'about'],
  // The pictures an owner may set behind an artist's name, under their page's key.
  artistBackgrounds: (id: number) => ['music', 'artists', id, 'backgrounds'],
  // A track's lyrics, under the music's prefix so a scan reads them again.
  lyrics: (id: number | null) => ['music', 'tracks', id, 'lyrics'],
  // The account's playlists, and each one's page under the same prefix.
  playlists: ['playlists'],
  playlistList: ['playlists', 'list'],
  playlist: (id: number | null) => ['playlists', id],
  // The services the account forwards its listens to.
  scrobbling: ['scrobbling'],
  albumMatchDiagnosis: (albumId: number) => ['music', 'albums', albumId, 'diagnosis'],
  albumMatchSearch: ({ albumId, query }: QueryKeysAlbumMatchSearchProps) => [
    'music',
    'albums',
    albumId,
    'match',
    query,
  ],
  matchSearch: ({ type, query, year, libraryId, subject }: QueryKeysMatchSearchProps) => [
    'match',
    type,
    query,
    year,
    libraryId,
    subject?.kind ?? null,
    subject?.id ?? null,
  ],
  metadataHealth: ['health', 'metadata'],
}

/**
 * Keys for the changes shown before the server answers. Changes under one
 * key go to the server one at a time and are read again together, so it
 * covers every change that reads again the same caches.
 */
export const mutationKeys = {
  // Any video's favourite: they all show in the same listings.
  favourite: ['favourite'],
  // Any show's or season's favourite: they all show on Favourites.
  itemFavourite: ['item-favourite'],
  // Any album's or artist's favourite: they all show in the same favourites.
  musicFavourite: ['music-favourite'],
  // Any rename or change of order of a playlist: the whole order is sent each time, so answers keep their order.
  playlist: ['playlist'],
  // Any mark as watched or unwatched: marks and their answers keep their order.
  watched: ['watched'],
  // Any library's pin: they all show in the libraries list and on home.
  pin: ['pin'],
  // Any change to the hero's lineup: the whole lineup is sent each time, so answers keep their order.
  heroCuration: ['hero-curation'],
  // Any account's access: they all show in the owner's list of members.
  members: ['members'],
  // Any library's place in the hero: they all show in the libraries list and in the hero.
  heroLibrary: ['hero-library'],
  // Any change to the libraries' order: the whole list is sent each time.
  libraryOrder: ['library-order'],
  // One library's sort, view or grouping, which only its page changes.
  libraryView: (libraryId: number) => ['library-view', libraryId],
  playbackSettings: ['settings', 'playback'],
  displaySettings: ['settings', 'display'],
}
