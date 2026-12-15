/**
 * Wren's pages, the same on every Wren: the paths a tab or a bare page lives at, and the segment
 * each page of one item or one list starts with. Each router writes its own placeholder after the
 * segment (expo-router's `[id]`, react-router's `:id`), by the param names below.
 */
export const WREN_PATHS = {
  home: '/',
  library: '/library',
  search: '/search',
  settings: '/settings',
  signIn: '/sign-in',
  nowPlaying: '/now-playing',
} as const

// The first segment of a page that shows one album, artist or playlist, or one of Library's lists.
export const WREN_PAGE_SEGMENTS = {
  album: 'album',
  artist: 'artist',
  playlist: 'playlist',
  collection: 'collection',
} as const

// The params a page reads from its path, or Library from its query.
export const WREN_ROUTE_PARAMS = { id: 'id', segment: 'segment', kind: 'kind' } as const
