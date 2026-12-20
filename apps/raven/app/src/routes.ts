import {
  DEVICE_LINK_PATH,
  type TitleRequestAsk,
  type ViewingSession,
  sessionQueryOf,
} from '@raven/core'

// The app's route paths, one per file under `app/`.
export const APP_ROUTES = {
  home: '/',
  signIn: '/sign-in',
  item: '/item/[id]',
  // Edit images for a movie, a show or a season, the owner's alone.
  itemImages: '/item/[id]/images',
  library: '/library/[id]',
  play: '/play/[mediaId]',
  album: '/album/[id]',
  artist: '/artist/[id]',
  saga: '/saga/[id]',
  playlist: '/playlist/[id]',
  nowPlaying: '/now-playing',
  search: '/search',
  favourites: '/favourites',
  continueWatching: '/continue-watching',
  binge: '/binge',
  comingSoon: '/coming-soon',
  comingSoonTitle: '/coming-soon/[type]/[tmdbId]',
  // A person's page, at the path raven web keeps it.
  person: '/people/[id]',
  libraries: '/libraries',
  settings: '/settings',
  downloads: '/downloads',
  // Where a phone or a tablet approves the code a TV shows, the path raven web approves it at.
  link: DEVICE_LINK_PATH,
} as const

/**
 * The params the routes carry, as `useLocalSearchParams` reads them: the ids their file names
 * hold, an item page's library and file, which ride in its query as the web's `?library=`
 * and `?file=` do, the search a library opens on, as the web's `?q=`, and the spot the player
 * starts at, as the desktop's play link's `?at=`.
 */
export const APP_ROUTE_PARAMS = {
  id: 'id',
  library: 'library',
  file: 'file',
  mediaId: 'mediaId',
  query: 'q',
  at: 'at',
  from: 'from',
  type: 'type',
  tmdbId: 'tmdbId',
} as const

// Where `?from=` starts the player: from the very beginning, whatever spot was saved.
export const PLAY_FROM = { start: 'start' } as const

// Each route's name as its navigator knows it: its file under `app/`, without the extension.
export const APP_SCREENS = {
  home: 'index',
  signIn: 'sign-in',
  item: 'item/[id]',
  itemImages: 'item/[id]/images',
  library: 'library/[id]',
  play: 'play/[mediaId]',
  album: 'album/[id]',
  artist: 'artist/[id]',
  saga: 'saga/[id]',
  playlist: 'playlist/[id]',
  nowPlaying: 'now-playing',
  search: 'search',
  favourites: 'favourites',
  continueWatching: 'continue-watching',
  binge: 'binge',
  comingSoon: 'coming-soon/index',
  comingSoonTitle: 'coming-soon/[type]/[tmdbId]',
  person: 'people/[id]',
  libraries: 'libraries',
  settings: 'settings',
  downloads: 'downloads',
  link: 'link',
} as const

/**
 * Where a card or a link takes the viewer: an item's page, its Edit images, the player, a
 * library, an album, an artist, a saga, one of the account's playlists, a title still to come
 * or a person's page.
 */
export const ROUTE_TARGETS = {
  item: 'item',
  images: 'images',
  play: 'play',
  library: 'library',
  album: 'album',
  artist: 'artist',
  saga: 'saga',
  playlist: 'playlist',
  upcoming: 'upcoming',
  person: 'person',
} as const

export type RouteTarget =
  | {
      kind: typeof ROUTE_TARGETS.item
      itemId: number
      // The library whose files alone the page shows; null to let the page choose.
      libraryId: number | null
      // The file the page's Play starts, for a card a movie was split onto; null otherwise.
      fileId: number | null
    }
  | {
      kind: typeof ROUTE_TARGETS.images
      itemId: number
      // The library whose pictures it starts on; null to start on the first that holds the title.
      libraryId: number | null
      // A file on the split card whose poster it chooses; null for the title's pictures.
      fileId: number | null
    }
  | {
      kind: typeof ROUTE_TARGETS.play
      mediaId: number
      // Where to start, in seconds, as Resume says; 0 starts where the server last saved.
      at: number
      // Starts at the very beginning, past any spot the server saved: Play from the beginning.
      isFromStart?: boolean
      // What the viewer chose to watch, which says what plays next; left out for the video's own (a show for an episode).
      session?: ViewingSession
    }
  | {
      kind: typeof ROUTE_TARGETS.library
      libraryId: number
      // The search the library opens on, as the web's `?q=`; empty for none.
      query: string
    }
  | { kind: typeof ROUTE_TARGETS.album; albumId: number }
  | { kind: typeof ROUTE_TARGETS.artist; artistId: number }
  // A saga's page, by the library that lists it and its TMDB collection's id.
  | { kind: typeof ROUTE_TARGETS.saga; libraryId: number; sagaId: string }
  | { kind: typeof ROUTE_TARGETS.playlist; playlistId: number }
  // A title still to come, on its own Coming soon page, by its type and TMDB id.
  | { kind: typeof ROUTE_TARGETS.upcoming; title: TitleRequestAsk }
  // A person's page and filmography, by raven's id for them.
  | { kind: typeof ROUTE_TARGETS.person; personId: number }

// An item's page, with neither a library nor a file named.
export const itemTarget = (itemId: number): RouteTarget => ({
  kind: ROUTE_TARGETS.item,
  itemId,
  libraryId: null,
  fileId: null,
})

type ItemTargetInProps = { itemId: number; libraryId: number | null }

// An item's page as library `libraryId` shows it, so its way back and its Play stay in that library; any library for null.
export const itemTargetIn = ({ itemId, libraryId }: ItemTargetInProps): RouteTarget => ({
  kind: ROUTE_TARGETS.item,
  itemId,
  libraryId,
  fileId: null,
})

type ParamOfProps = { name: string; value: number | string | null }

// A param's value, left out when there is none.
const paramOf = ({ name, value }: ParamOfProps) =>
  value === null || value === '' ? {} : { [name]: String(value) }

// A route and its params, as the router takes them.
export type Href = {
  pathname: (typeof APP_ROUTES)[keyof typeof APP_ROUTES]
  params: Record<string, string>
}

// Where `target` is, as the router takes it.
export const hrefOf = (target: RouteTarget): Href => {
  switch (target.kind) {
    case ROUTE_TARGETS.item:
      return {
        pathname: APP_ROUTES.item,
        params: {
          [APP_ROUTE_PARAMS.id]: String(target.itemId),
          ...paramOf({ name: APP_ROUTE_PARAMS.library, value: target.libraryId }),
          ...paramOf({ name: APP_ROUTE_PARAMS.file, value: target.fileId }),
        },
      }
    case ROUTE_TARGETS.images:
      return {
        pathname: APP_ROUTES.itemImages,
        params: {
          [APP_ROUTE_PARAMS.id]: String(target.itemId),
          ...paramOf({ name: APP_ROUTE_PARAMS.library, value: target.libraryId }),
          ...paramOf({ name: APP_ROUTE_PARAMS.file, value: target.fileId }),
        },
      }
    case ROUTE_TARGETS.play:
      return {
        pathname: APP_ROUTES.play,
        params: {
          [APP_ROUTE_PARAMS.mediaId]: String(target.mediaId),
          ...paramOf({ name: APP_ROUTE_PARAMS.at, value: target.at > 0 ? target.at : null }),
          ...paramOf({
            name: APP_ROUTE_PARAMS.from,
            value: target.isFromStart === true ? PLAY_FROM.start : null,
          }),
          ...(target.session === undefined ? {} : sessionQueryOf(target.session)),
        },
      }
    case ROUTE_TARGETS.library:
      return {
        pathname: APP_ROUTES.library,
        params: {
          [APP_ROUTE_PARAMS.id]: String(target.libraryId),
          ...paramOf({ name: APP_ROUTE_PARAMS.query, value: target.query }),
        },
      }
    case ROUTE_TARGETS.album:
      return {
        pathname: APP_ROUTES.album,
        params: { [APP_ROUTE_PARAMS.id]: String(target.albumId) },
      }
    case ROUTE_TARGETS.artist:
      return {
        pathname: APP_ROUTES.artist,
        params: { [APP_ROUTE_PARAMS.id]: String(target.artistId) },
      }
    case ROUTE_TARGETS.saga:
      return {
        pathname: APP_ROUTES.saga,
        params: {
          [APP_ROUTE_PARAMS.id]: target.sagaId,
          [APP_ROUTE_PARAMS.library]: String(target.libraryId),
        },
      }
    case ROUTE_TARGETS.playlist:
      return {
        pathname: APP_ROUTES.playlist,
        params: { [APP_ROUTE_PARAMS.id]: String(target.playlistId) },
      }
    case ROUTE_TARGETS.upcoming:
      return {
        pathname: APP_ROUTES.comingSoonTitle,
        params: {
          [APP_ROUTE_PARAMS.type]: target.title.type,
          [APP_ROUTE_PARAMS.tmdbId]: target.title.tmdbId,
        },
      }
    case ROUTE_TARGETS.person:
      return {
        pathname: APP_ROUTES.person,
        params: { [APP_ROUTE_PARAMS.id]: String(target.personId) },
      }
    default: {
      const unknown: never = target
      return unknown
    }
  }
}

// A spot in seconds a route param names; 0, the server's own spot, for anything but one.
export const secondsOf = (param: unknown): number => {
  const seconds = typeof param === 'string' ? Number(param) : Number.NaN
  return Number.isFinite(seconds) && seconds > 0 ? seconds : 0
}

// The search through every library, opened on `query`: what the viewer typed in a header's field.
export const searchHrefOf = (query: string): Href => ({
  pathname: APP_ROUTES.search,
  params: paramOf({ name: APP_ROUTE_PARAMS.query, value: query }),
})
