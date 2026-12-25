import {
  ALBUMS_ORDER_PARAM,
  GENRE_PARAM,
  LIBRARY_SEGMENTS,
  type LibrarySegment,
  RECENT_KINDS,
  type RecentPage,
  type RecentSort,
  WREN_PAGE_SEGMENTS,
  WREN_PATHS,
  WREN_ROUTE_PARAMS,
} from '@raven/wren'

// Wren's route paths, one per file under `app/`.
export const WREN_ROUTES = WREN_PATHS

// The pages a listing opens, each named by the id in its path.
export const WREN_PAGES = {
  album: `/${WREN_PAGE_SEGMENTS.album}/[${WREN_ROUTE_PARAMS.id}]`,
  artist: `/${WREN_PAGE_SEGMENTS.artist}/[${WREN_ROUTE_PARAMS.id}]`,
  playlist: `/${WREN_PAGE_SEGMENTS.playlist}/[${WREN_ROUTE_PARAMS.id}]`,
} as const

// Library's categories, each a page the stack pushes, named by its kind in its path.
const COLLECTION_PAGE = `/${WREN_PAGE_SEGMENTS.collection}/[${WREN_ROUTE_PARAMS.kind}]` as const

type WrenPage = (typeof WREN_PAGES)[keyof typeof WREN_PAGES]

// Where one of Library's lists is: its category page, `/collection/albums`.
export const libraryHref = (segment: LibrarySegment) => ({
  pathname: COLLECTION_PAGE,
  params: { [WREN_ROUTE_PARAMS.kind]: segment },
})

// What Albums is opened with: an order or a genre, by its query parameter.
type AlbumsOpening = Readonly<Record<string, string>>

const albumsHref = <Opening extends AlbumsOpening>(opening: Opening) => {
  const { pathname, params } = libraryHref(LIBRARY_SEGMENTS.albums)
  return { pathname, params: { ...params, ...opening } }
}

type AlbumsInOrderHrefProps = { sort: RecentSort }

// Albums, opened in the order Home's albums were in, so See all keeps the order it showed.
export const albumsInOrderHref = ({ sort }: AlbumsInOrderHrefProps) =>
  albumsHref({ [ALBUMS_ORDER_PARAM]: sort })

// Albums, opened on one genre, by its name.
export const genreHref = (genre: string) => albumsHref({ [GENRE_PARAM]: genre })

// A category page's address as it shows in the path, for telling which one is open.
export const collectionPathOf = (segment: LibrarySegment): string =>
  COLLECTION_PAGE.replace(`[${WREN_ROUTE_PARAMS.kind}]`, segment)

// Each route's name as its navigator knows it: its file under `app/`, without the extension.
export const WREN_SCREENS = {
  tabs: '(tabs)',
  signIn: 'sign-in',
  album: 'album/[id]',
  artist: 'artist/[id]',
  playlist: 'playlist/[id]',
  collection: 'collection/[kind]',
  nowPlaying: 'now-playing',
} as const

// The tabs' names as the tab navigator knows them, inside `app/(tabs)/`.
export const WREN_TABS = {
  home: 'index',
  library: 'library',
  search: 'search',
  settings: 'settings',
} as const

type PageHrefProps = { page: WrenPage; id: number }

// Where a page of one album, artist or playlist lives.
export const pageHref = ({ page, id }: PageHrefProps) => ({
  pathname: page,
  params: { [WREN_ROUTE_PARAMS.id]: String(id) },
})

// The page each kind of recent search opens.
const RECENT_PAGES = {
  [RECENT_KINDS.artist]: WREN_PAGES.artist,
  [RECENT_KINDS.album]: WREN_PAGES.album,
} as const satisfies Record<RecentPage['kind'], WrenPage>

// Where a recent artist or album opens: its page.
export const recentPageHref = ({ kind, id }: RecentPage) =>
  pageHref({ page: RECENT_PAGES[kind], id })
