import type { QueryFilters } from '@tanstack/react-query'

/**
 * Every segment a cache key is made of. Each query builds its own key from
 * these where it is declared (`ravenQueriesFor`, `playerQueriesFor`, the
 * account queries); `KEY_PREFIXES` builds the prefixes a change reads again
 * by. An id may be null in a key for a query that waits on it (`skipToken`).
 */
export const KEY_ROOTS = {
  account: 'account',
  accountData: 'account-data',
  admin: 'admin',
  albums: 'albums',
  artists: 'artists',
  auth: 'auth',
  backgrounds: 'backgrounds',
  about: 'about',
  bingeState: 'binge-state',
  browse: 'browse',
  candidates: 'candidates',
  cart: 'cart',
  covers: 'covers',
  config: 'config',
  count: 'count',
  counts: 'counts',
  curation: 'curation',
  custom: 'custom',
  deviceSignIn: 'device-sign-in',
  diagnosis: 'diagnosis',
  display: 'display',
  dolbyVision: 'dolby-vision',
  duplicates: 'duplicates',
  everyone: 'everyone',
  favourites: 'favourites',
  filters: 'filters',
  frames: 'frames',
  health: 'health',
  hero: 'hero',
  history: 'history',
  home: 'home',
  images: 'images',
  inProgress: 'in-progress',
  index: 'index',
  items: 'items',
  libraries: 'libraries',
  limits: 'limits',
  list: 'list',
  location: 'location',
  lock: 'lock',
  lyrics: 'lyrics',
  markers: 'markers',
  match: 'match',
  me: 'me',
  media: 'media',
  members: 'members',
  metadata: 'metadata',
  mixes: 'mixes',
  music: 'music',
  next: 'next',
  notifications: 'notifications',
  own: 'own',
  page: 'page',
  people: 'people',
  pictureSubtitles: 'pictureSubtitles',
  pins: 'pins',
  playHistory: 'play-history',
  playback: 'playback',
  playlists: 'playlists',
  preferences: 'preferences',
  profile: 'profile',
  recent: 'recent',
  remoteAccess: 'remote-access',
  reports: 'reports',
  requests: 'requests',
  rows: 'rows',
  sagas: 'sagas',
  scrobbling: 'scrobbling',
  search: 'search',
  seasons: 'seasons',
  serverLibraries: 'server-libraries',
  serverNames: 'server-names',
  servers: 'servers',
  settings: 'settings',
  shows: 'shows',
  songs: 'songs',
  streams: 'streams',
  studios: 'studios',
  subtitles: 'subtitles',
  ticket: 'ticket',
  titles: 'titles',
  tracks: 'tracks',
  unmatched: 'unmatched',
  upcoming: 'upcoming',
} as const

const R = KEY_ROOTS

// One library and everything listed under it.
const libraryKey = (libraryId: number | null) => [R.libraries, libraryId]

/**
 * The prefixes a change reads again, or edits under, by. A query whose own
 * key is one of them (the libraries, one library, one item) takes it from
 * here, so a key is still written once.
 */
export const KEY_PREFIXES = {
  // Everything the sign-in gate reads.
  auth: [R.auth],
  // Whether accounts are on, which a change of server keeps.
  authConfig: [R.auth, R.config],
  // The account's own rows in its Supabase database, which stay as they are when the app changes server.
  accountData: [R.accountData],
  // The account's pins, whoever is signed in.
  accountPins: [R.accountData, R.pins],
  libraries: [R.libraries],
  library: libraryKey,
  // Every media list of a library, whatever its search and sort.
  mediaLists: (libraryId: number) => [...libraryKey(libraryId), R.media],
  // Everything a TV library's shows list by: its pages of shows and of seasons, and its index.
  showLists: (libraryId: number) => [...libraryKey(libraryId), R.shows],
  // Every page of a library's videos, under its listings.
  mediaPages: (libraryId: number) => [...libraryKey(libraryId), R.media, R.page],
  // Every page of a library's shows, under its show listings.
  showPages: (libraryId: number) => [...libraryKey(libraryId), R.shows, R.page],
  // Every page of a TV library's seasons, under its show listings, whose search and order they go by.
  seasonPages: (libraryId: number) => [...libraryKey(libraryId), R.shows, R.seasons],
  // A library's show indexes, which hold the files no show was found for.
  showIndexes: (libraryId: number) => [...libraryKey(libraryId), R.shows, R.index],
  // A library's sagas, which a picked backdrop edits.
  sagas: (libraryId: number | null) => [...libraryKey(libraryId), R.sagas],
  // The studios and each one's page: a library's own under the library, every library's under Home, since whatever changes Home's titles changes theirs.
  studios: (libraryId: number | null) =>
    libraryId === null ? [R.home, R.studios] : [...libraryKey(libraryId), R.studios],
  // A library's files no title was found for.
  unmatched: (libraryId: number) => [...libraryKey(libraryId), R.unmatched],
  // Every history of a library, or of all of them.
  historyLists: (libraryId: number | null) => [...libraryKey(libraryId), R.history],
  // Every video's own queries: the item, its tracks, subtitles and location.
  allMedia: [R.media],
  // One video and its own queries.
  media: (id: number | null) => [R.media, id],
  favourites: [R.favourites],
  // Every list of favourite shows and seasons, across libraries and each library's own.
  favouriteTitles: [R.favourites, R.titles],
  // The account's binge lists, under every host's own account suffix.
  bingeState: [R.bingeState],
  home: [R.home],
  // The hero's titles, under home's key so whatever reads home again reads them again too.
  hero: [R.home, R.hero],
  // The admin's lineup for the hero.
  heroCuration: [R.hero, R.curation],
  // The account's own notifications.
  notifications: [R.notifications],
  // Every search from home.
  homeSearches: [R.home, R.search],
  // Every search for people from home, under home's key since what the libraries hold decides whom it finds.
  peopleSearches: [R.home, R.people],
  // Every library's row on home, whichever order each is in.
  homeRows: [R.home, R.rows],
  upcoming: [R.upcoming],
  requests: [R.requests],
  // The account's request cart, under the requests' key so a new request reads it again.
  requestCart: [R.requests, R.cart],
  // Each member's daily budget, for the owner.
  requestLimits: [R.requests, R.limits],
  // Every item page, so a match or refresh refetches them all.
  items: [R.items],
  // One item's page and what hangs under it: its images, metadata and next episode.
  item: (id: number | null) => [R.items, id],
  // What an item could show, in every library, each library's choice under it.
  itemImages: (id: number) => [R.items, id, R.images],
  // What an item's page shows against what TMDB says.
  itemMetadata: (id: number) => [R.items, id, R.metadata],
  // Every album's and artist's page: one prefix a match or a scan reads again.
  music: [R.music],
  // The account's playlists, and each one's page.
  playlists: [R.playlists],
} as const

/**
 * What a library's videos hold beside the whole list, under the list's own
 * prefix so whatever reads the listing again reads these again too.
 */
const LISTING_PARTS = [R.page, R.index] as const

const isListingPart = (part: unknown): boolean => LISTING_PARTS.some((listed) => listed === part)

// A library's whole listings of videos, not their pages or index, which hold another shape.
export const wholeListings = (libraryId: number): QueryFilters => {
  const queryKey = KEY_PREFIXES.mediaLists(libraryId)
  return { queryKey, predicate: (query) => !isListingPart(query.queryKey[queryKey.length]) }
}
