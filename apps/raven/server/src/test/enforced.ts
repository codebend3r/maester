import { copyFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { NestFastifyApplication } from '@nestjs/platform-fastify'
import {
  AUTH_HEADERS,
  AUTH_PATHS,
  BUG_REPORT_PATHS,
  DEVICE_DOWNLOAD_PATHS,
  DOWNLOAD_PERMITS_PATH,
  DOWNLOAD_PERMIT_HEADER,
  type DownloadPermit,
  type ApiClient,
  HLS_PARAMS,
  HLS_PATHS,
  ITEM_TYPES,
  LIBRARY_KINDS,
  LIVE_STREAM_PATHS,
  MEDIA_TICKET_PARAM,
  NOTIFICATION_PATHS,
  type MediaOrigin,
  PICTURE_PATHS,
  PLAY_HISTORY_PATHS,
  REMOTE_ACCESS_PATHS,
  SCROBBLING_PATHS,
  DISCOVERY_PATHS,
  createApiClient,
  isAuthRefusal,
  isDownloadPermits,
  isMediaTicket,
} from '@raven/core'
import { CACHE_POLICIES, CONTENT_TYPES, HEADERS } from '@shared/server'
import { createApp } from '@/app'
import { ACCOUNT_REQUIREMENTS } from '@/auth/accountGuard'
import { PASS_KINDS, type PassKind } from '@/auth/accountPasses'
import type { LastFmKeys } from '@/config'
import { MetadataRepository } from '@/metadata/metadataRepository'
import { RATE_TIERS, type RateTier } from '@/rateLimits/rateTiers'
import { MetadataService } from '@/metadata/metadataService'
import type { OutboundFetch } from '@/outboundFetch'
import { LISTENBRAINZ_API } from '@/music/listenBrainzClient'
import { NIGHTLY_SCAN_PATH } from '@/scanner/nightlyScanController'
import { ScannerService } from '@/scanner/scannerService'
import { LASTFM_API } from '@/scrobbling/lastFmScrobbler'
import { ThumbnailService } from '@/thumbnails/thumbnailService'
import { NOT_WATCHING, ROUTE_METHODS, cookieSet, testConfig } from '@/test/app'
import {
  AUTH_TEST_CONFIG,
  AUTH_TEST_IDS,
  authCookie,
  authFixture,
  bearerHeaders,
} from '@/test/auth'
import { encodeClip, encodeTrack } from '@/test/clips'
import { type FakeShow, fakeTmdb } from '@/test/fakeTmdb'
import { injectFetch } from '@/test/server'

const { get: GET, post: POST, put: PUT, delete: DELETE } = ROUTE_METHODS
const { anyone, session, approved, owner } = ACCOUNT_REQUIREMENTS

/**
 * Every route the server declares, with the account it asks for once
 * accounts are `ready`. A route missing here, or declared differently, fails
 * the inventory test, so a new route is never open by accident.
 */
export const ROUTES = {
  adminLock: { method: GET, path: '/api/admin', account: approved },
  adminKeepUnlocked: { method: POST, path: '/api/admin/keep-unlocked', account: approved },
  adminRelock: { method: POST, path: '/api/admin/lock', account: approved },
  adminUnlock: { method: POST, path: '/api/admin/unlock', account: approved },
  authConfig: { method: GET, path: AUTH_PATHS.config, account: anyone },
  accountTicket: { method: POST, path: AUTH_PATHS.ticket, account: approved },
  members: { method: GET, path: AUTH_PATHS.members, account: owner },
  memberStatus: { method: POST, path: AUTH_PATHS.memberStatus, account: owner },
  downloadPermits: { method: POST, path: DOWNLOAD_PERMITS_PATH, account: approved },
  events: { method: GET, path: '/api/events', account: approved },
  binge: { method: GET, path: '/api/binge', account: approved },
  bingeTip: { method: PUT, path: '/api/binge/tip', account: approved },
  setBinge: { method: PUT, path: '/api/binge/:id', account: approved },
  favourites: { method: GET, path: '/api/favourites', account: approved },
  favouriteTitles: { method: GET, path: '/api/favourites/titles', account: approved },
  favouriteAlbums: { method: GET, path: '/api/favourites/albums', account: approved },
  favouriteArtists: { method: GET, path: '/api/favourites/artists', account: approved },
  browse: { method: GET, path: '/api/fs/browse', account: owner },
  health: { method: GET, path: '/api/health', account: anyone },
  home: { method: GET, path: '/api/home', account: approved },
  homeHero: { method: GET, path: '/api/home/hero', account: approved },
  homeAlbums: { method: GET, path: '/api/home/albums', account: approved },
  homeInProgress: { method: GET, path: '/api/home/in-progress', account: approved },
  homeRow: { method: GET, path: '/api/home/rows/:id', account: approved },
  homeSearch: { method: GET, path: '/api/home/search', account: approved },
  upcoming: { method: GET, path: '/api/upcoming', account: approved },
  upcomingShelf: { method: GET, path: '/api/upcoming/:shelf', account: approved },
  upcomingSearch: { method: GET, path: '/api/upcoming/search', account: approved },
  upcomingTitle: { method: GET, path: '/api/upcoming/:type/:tmdbId', account: approved },
  requests: { method: GET, path: '/api/requests', account: approved },
  everyonesRequests: { method: GET, path: '/api/requests/everyone', account: owner },
  makeRequest: { method: POST, path: '/api/requests', account: approved },
  requestHolding: { method: GET, path: '/api/requests/:type/:tmdbId', account: approved },
  requestCart: { method: GET, path: '/api/request-cart', account: approved },
  addToRequestCart: { method: POST, path: '/api/request-cart', account: approved },
  removeFromRequestCart: {
    method: DELETE,
    path: '/api/request-cart/:type/:tmdbId',
    account: approved,
  },
  orderRequestCart: { method: PUT, path: '/api/request-cart/order', account: approved },
  checkOutRequestCart: { method: POST, path: '/api/request-cart/checkout', account: approved },
  requestLimits: { method: GET, path: '/api/request-limits', account: owner },
  setRequestLimit: { method: PUT, path: '/api/request-limits/:account', account: owner },
  heroCuration: { method: GET, path: '/api/hero/curation', account: owner },
  setHeroCuration: { method: PUT, path: '/api/hero/curation', account: owner },
  heroCandidates: { method: GET, path: '/api/hero/candidates', account: owner },
  cachedImage: { method: GET, path: '/api/images/:use/:file', account: approved },
  item: { method: GET, path: '/api/items/:id', account: approved },
  itemFavourite: { method: PUT, path: '/api/items/:id/favourite', account: approved },
  itemRating: { method: PUT, path: '/api/items/:id/rating', account: approved },
  itemImages: { method: GET, path: '/api/items/:id/images', account: owner },
  itemImage: { method: GET, path: '/api/items/:id/images/:kind', account: approved },
  chooseItemImage: { method: PUT, path: '/api/items/:id/images/:kind', account: owner },
  itemLocalImage: { method: GET, path: '/api/items/:id/images/:kind/local', account: approved },
  matchItem: { method: PUT, path: '/api/items/:id/match', account: owner },
  itemMetadata: { method: GET, path: '/api/items/:id/metadata', account: owner },
  editItemMetadata: { method: PUT, path: '/api/items/:id/metadata', account: owner },
  nextEpisode: { method: GET, path: '/api/items/:id/next', account: approved },
  refreshItem: { method: POST, path: '/api/items/:id/refresh', account: owner },
  shuffle: { method: GET, path: '/api/items/:id/shuffle', account: approved },
  libraries: { method: GET, path: '/api/libraries', account: approved },
  nightlyScan: { method: POST, path: NIGHTLY_SCAN_PATH, account: anyone },
  createLibrary: { method: POST, path: '/api/libraries', account: owner },
  library: { method: GET, path: '/api/libraries/:id', account: approved },
  reorderLibraries: { method: PUT, path: '/api/libraries/order', account: owner },
  setLibraryInHero: { method: PUT, path: '/api/libraries/:id/hero', account: owner },
  updateLibrary: { method: PUT, path: '/api/libraries/:id', account: owner },
  deleteLibrary: { method: DELETE, path: '/api/libraries/:id', account: owner },
  libraryCounts: { method: GET, path: '/api/libraries/:id/counts', account: approved },
  duplicates: { method: GET, path: '/api/libraries/:id/duplicates', account: approved },
  dolbyVision: { method: GET, path: '/api/libraries/:id/dolby-vision', account: approved },
  joinDuplicates: { method: POST, path: '/api/libraries/:id/duplicates/join', account: owner },
  splitDuplicates: { method: POST, path: '/api/libraries/:id/duplicates/split', account: owner },
  libraryFavourites: { method: GET, path: '/api/libraries/:id/favourites', account: approved },
  libraryFavouriteTitles: {
    method: GET,
    path: '/api/libraries/:id/favourites/titles',
    account: approved,
  },
  history: { method: GET, path: '/api/libraries/:id/history', account: approved },
  inProgress: { method: GET, path: '/api/libraries/:id/in-progress', account: approved },
  matchLibrary: { method: POST, path: '/api/libraries/:id/match', account: owner },
  mergeAlbums: { method: POST, path: '/api/libraries/:id/albums/merge', account: owner },
  smartMatchAlbums: {
    method: POST,
    path: '/api/libraries/:id/albums/smart-match',
    account: owner,
  },
  rematchAlbumCovers: {
    method: POST,
    path: '/api/libraries/:id/albums/rematch-covers',
    account: owner,
  },
  libraryMedia: { method: GET, path: '/api/libraries/:id/media', account: approved },
  libraryMediaPage: { method: GET, path: '/api/libraries/:id/media/page', account: approved },
  libraryMediaIndex: { method: GET, path: '/api/libraries/:id/media/index', account: approved },
  quickScan: { method: POST, path: '/api/libraries/:id/quick-scan', account: owner },
  updateRatings: { method: POST, path: '/api/libraries/:id/ratings', account: owner },
  sagas: { method: GET, path: '/api/libraries/:id/sagas', account: approved },
  studios: { method: GET, path: '/api/studios', account: approved },
  studioTitles: { method: GET, path: '/api/studios/:key', account: approved },
  libraryStudios: { method: GET, path: '/api/libraries/:id/studios', account: approved },
  libraryStudioTitles: {
    method: GET,
    path: '/api/libraries/:id/studios/:key',
    account: approved,
  },
  sagaBackdrop: {
    method: PUT,
    path: '/api/libraries/:id/sagas/:sagaId/backdrop',
    account: owner,
  },
  scan: { method: POST, path: '/api/libraries/:id/scan', account: owner },
  cancelScan: { method: POST, path: '/api/libraries/:id/scan/cancel', account: owner },
  cancelQuickScan: { method: POST, path: '/api/libraries/:id/quick-scan/cancel', account: owner },
  cancelRatings: { method: POST, path: '/api/libraries/:id/ratings/cancel', account: owner },
  scanMarkers: { method: POST, path: '/api/libraries/:id/markers', account: owner },
  scanControl: { method: GET, path: '/api/admin/scans', account: owner },
  setScanControl: { method: PUT, path: '/api/admin/scans', account: owner },
  shows: { method: GET, path: '/api/libraries/:id/shows', account: approved },
  showPage: { method: GET, path: '/api/libraries/:id/shows/page', account: approved },
  seasonPage: { method: GET, path: '/api/libraries/:id/seasons/page', account: approved },
  showIndex: { method: GET, path: '/api/libraries/:id/shows/index', account: approved },
  listingFilters: { method: GET, path: '/api/libraries/:id/filters', account: approved },
  unmatched: { method: GET, path: '/api/libraries/:id/unmatched', account: approved },
  libraryView: { method: PUT, path: '/api/libraries/:id/view', account: approved },
  libraryArtists: { method: GET, path: '/api/libraries/:id/artists', account: approved },
  libraryAlbums: { method: GET, path: '/api/libraries/:id/albums', account: approved },
  libraryTracks: { method: GET, path: '/api/libraries/:id/tracks', account: approved },
  album: { method: GET, path: '/api/albums/:id', account: approved },
  albumMatchSearch: { method: GET, path: '/api/albums/:id/match/search', account: owner },
  albumMatchDiagnosis: { method: GET, path: '/api/albums/:id/match/diagnosis', account: owner },
  setAlbumMatch: { method: PUT, path: '/api/albums/:id/match', account: owner },
  albumCovers: { method: GET, path: '/api/albums/:id/covers', account: owner },
  setAlbumCover: { method: PUT, path: '/api/albums/:id/cover', account: owner },
  albumFavourite: { method: PUT, path: '/api/albums/:id/favourite', account: approved },
  artist: { method: GET, path: '/api/artists/:id', account: approved },
  artistAbout: { method: GET, path: '/api/artists/:id/about', account: approved },
  artistFavourite: { method: PUT, path: '/api/artists/:id/favourite', account: approved },
  artistBackgrounds: { method: GET, path: '/api/artists/:id/backgrounds', account: owner },
  setArtistBackground: { method: PUT, path: '/api/artists/:id/background', account: owner },
  lyrics: { method: GET, path: '/api/tracks/:id/lyrics', account: approved },
  playlists: { method: GET, path: '/api/playlists', account: approved },
  createPlaylist: { method: POST, path: '/api/playlists', account: approved },
  playlist: { method: GET, path: '/api/playlists/:id', account: approved },
  renamePlaylist: { method: PUT, path: '/api/playlists/:id', account: approved },
  deletePlaylist: { method: DELETE, path: '/api/playlists/:id', account: approved },
  replacePlaylistTracks: { method: PUT, path: '/api/playlists/:id/tracks', account: approved },
  appendPlaylistTracks: { method: POST, path: '/api/playlists/:id/tracks', account: approved },
  playlistSharing: { method: PUT, path: '/api/playlists/:id/sharing', account: approved },
  copyPlaylist: { method: POST, path: '/api/playlists/:id/copy', account: approved },
  mixes: { method: GET, path: DISCOVERY_PATHS.mixes, account: approved },
  mix: { method: GET, path: DISCOVERY_PATHS.mix, account: approved },
  radio: { method: GET, path: DISCOVERY_PATHS.radio, account: approved },
  recentAlbums: { method: GET, path: DISCOVERY_PATHS.recent, account: approved },
  scrobbling: { method: GET, path: SCROBBLING_PATHS.root, account: approved },
  linkListenBrainz: { method: PUT, path: SCROBBLING_PATHS.listenBrainz, account: approved },
  startLastFm: { method: POST, path: SCROBBLING_PATHS.lastFmStart, account: approved },
  lastFmCallback: { method: GET, path: SCROBBLING_PATHS.lastFmCallback, account: anyone },
  unlinkScrobbling: { method: DELETE, path: SCROBBLING_PATHS.service, account: approved },
  lockState: { method: GET, path: '/api/lock', account: approved },
  relock: { method: POST, path: '/api/lock/lock', account: approved },
  unlock: { method: POST, path: '/api/lock/unlock', account: approved },
  matchSearch: { method: GET, path: '/api/match/search', account: owner },
  me: { method: GET, path: AUTH_PATHS.me, account: session },
  mediaOrigins: { method: GET, path: '/api/media-origins', account: approved },
  ping: { method: GET, path: '/api/media-origins/ping', account: anyone },
  media: { method: GET, path: '/api/media/:id', account: approved },
  deleteMedia: { method: DELETE, path: '/api/media/:id', account: owner },
  mediaFavourite: { method: PUT, path: '/api/media/:id/favourite', account: approved },
  file: { method: GET, path: '/api/media/:id/file', account: approved },
  transcode: { method: GET, path: '/api/media/:id/transcode', account: approved },
  deviceDownload: { method: GET, path: DEVICE_DOWNLOAD_PATHS.prepare, account: approved },
  deviceDownloadFile: { method: GET, path: DEVICE_DOWNLOAD_PATHS.file, account: approved },
  hlsMaster: { method: GET, path: HLS_PATHS.master, account: approved },
  hlsVideo: { method: GET, path: HLS_PATHS.video, account: approved },
  hlsInit: { method: GET, path: HLS_PATHS.init, account: approved },
  hlsSegment: { method: GET, path: HLS_PATHS.segment, account: approved },
  hlsSubtitles: { method: GET, path: HLS_PATHS.subtitles, account: approved },
  hlsSubtitleSegment: { method: GET, path: HLS_PATHS.subtitleSegment, account: approved },
  location: { method: GET, path: '/api/media/:id/location', account: owner },
  matchMedia: { method: PUT, path: '/api/media/:id/match', account: owner },
  plays: { method: POST, path: '/api/media/:id/plays', account: approved },
  progress: { method: PUT, path: '/api/media/:id/progress', account: approved },
  stream: { method: GET, path: '/api/media/:id/stream', account: approved },
  mediaStreams: { method: GET, path: '/api/media/:id/streams', account: approved },
  subtitles: { method: GET, path: '/api/media/:id/subtitles/:trackId', account: approved },
  thumbnail: { method: GET, path: '/api/media/:id/thumbnail', account: approved },
  mediaTicket: { method: GET, path: '/api/media/:id/ticket', account: approved },
  nextInSession: { method: GET, path: '/api/media/:id/next', account: approved },
  markers: { method: GET, path: '/api/media/:id/markers', account: approved },
  frames: { method: GET, path: '/api/media/:id/frames', account: approved },
  frame: { method: GET, path: '/api/media/:id/frames/:index', account: approved },
  tracks: { method: GET, path: '/api/media/:id/tracks', account: approved },
  people: { method: GET, path: '/api/people', account: approved },
  person: { method: GET, path: '/api/people/:id', account: approved },
  itemPicture: { method: GET, path: PICTURE_PATHS.item, account: anyone },
  photoPicture: { method: GET, path: PICTURE_PATHS.photo, account: anyone },
  artistPicture: { method: GET, path: PICTURE_PATHS.artist, account: anyone },
  artistBackgroundPicture: { method: GET, path: PICTURE_PATHS.artistBackground, account: anyone },
  albumCover: { method: GET, path: PICTURE_PATHS.album, account: anyone },
  albumCoverOptionPicture: { method: GET, path: PICTURE_PATHS.albumCoverOption, account: anyone },
  studioPicture: { method: GET, path: PICTURE_PATHS.studio, account: anyone },
  personPhoto: { method: GET, path: '/api/people/:id/photo', account: approved },
  reviewAvatar: { method: GET, path: '/api/reviews/:id/avatar', account: approved },
  reportError: { method: POST, path: BUG_REPORT_PATHS.reports, account: approved },
  bugReports: { method: GET, path: BUG_REPORT_PATHS.reports, account: owner },
  bugReportStatus: { method: PUT, path: BUG_REPORT_PATHS.status, account: owner },
  bugReportArchive: { method: PUT, path: BUG_REPORT_PATHS.archive, account: owner },
  bugReportsArchive: { method: POST, path: BUG_REPORT_PATHS.archiveByStatus, account: owner },
  bugReportDelete: { method: DELETE, path: BUG_REPORT_PATHS.report, account: owner },
  playHistory: { method: GET, path: PLAY_HISTORY_PATHS.own, account: approved },
  notifications: { method: GET, path: NOTIFICATION_PATHS.own, account: approved },
  logNotification: { method: POST, path: NOTIFICATION_PATHS.own, account: approved },
  everyonesHistory: { method: GET, path: PLAY_HISTORY_PATHS.everyone, account: owner },
  startListen: { method: POST, path: PLAY_HISTORY_PATHS.startListen, account: approved },
  reportListen: { method: PUT, path: PLAY_HISTORY_PATHS.listen, account: approved },
  displaySettings: { method: GET, path: '/api/settings/display', account: approved },
  saveDisplaySettings: { method: PUT, path: '/api/settings/display', account: owner },
  playbackSettings: { method: GET, path: '/api/settings/playback', account: approved },
  savePlaybackSettings: { method: PUT, path: '/api/settings/playback', account: owner },
  remoteAccess: { method: GET, path: REMOTE_ACCESS_PATHS.settings, account: owner },
  saveRemoteAccess: { method: PUT, path: REMOTE_ACCESS_PATHS.settings, account: owner },
  remoteAccessEcho: { method: GET, path: REMOTE_ACCESS_PATHS.echo, account: anyone },
  streams: { method: GET, path: LIVE_STREAM_PATHS.everyone, account: owner },
  myStreams: { method: GET, path: LIVE_STREAM_PATHS.mine, account: approved },
  stopStream: { method: POST, path: LIVE_STREAM_PATHS.stop, account: owner },
  watched: { method: PUT, path: '/api/watched', account: approved },
} as const

export type Route = (typeof ROUTES)[keyof typeof ROUTES]

/**
 * The routes each kind of account pass opens under accounts `ready`: an HLS
 * session's capability, in place of an account ticket, every route that
 * names the session; and the pass an account ticket earns by opening its
 * file, past the ticket's five minutes, that file alone, its transcodes and its device copy.
 */
export const PASS_ROUTES = {
  [PASS_KINDS.capability]: [
    ROUTES.hlsVideo,
    ROUTES.hlsInit,
    ROUTES.hlsSegment,
    ROUTES.hlsSubtitles,
    ROUTES.hlsSubtitleSegment,
  ],
  [PASS_KINDS.ticket]: [ROUTES.file, ROUTES.transcode, ROUTES.deviceDownloadFile],
} as const satisfies Record<PassKind, readonly Route[]>

/**
 * The routes counted in each tier but `standard`, which holds every other
 * route: `strict` for those that check or hand out a secret, `media` for the
 * media plane's bytes and its ping.
 */
export const RATE_ROUTES = {
  [RATE_TIERS.strict]: [
    ROUTES.unlock,
    ROUTES.adminUnlock,
    ROUTES.remoteAccessEcho,
    ROUTES.nightlyScan,
    ROUTES.accountTicket,
    ROUTES.mediaTicket,
    ROUTES.downloadPermits,
  ],
  [RATE_TIERS.media]: [
    ROUTES.ping,
    ROUTES.file,
    ROUTES.stream,
    ROUTES.transcode,
    ROUTES.deviceDownloadFile,
    ROUTES.subtitles,
    ROUTES.hlsMaster,
    ROUTES.hlsVideo,
    ROUTES.hlsInit,
    ROUTES.hlsSegment,
    ROUTES.hlsSubtitles,
    ROUTES.hlsSubtitleSegment,
  ],
} as const satisfies Record<Exclude<RateTier, typeof RATE_TIERS.standard>, readonly Route[]>

type PathOfProps = {
  route: Route
  params?: Record<string, number | string>
}

// `path` with each `:name` filled from `params`, else with `1`.
export const pathOf = ({ route, params = {} }: PathOfProps): string =>
  route.path
    .split('/')
    .map((segment) => (segment.startsWith(':') ? String(params[segment.slice(1)] ?? 1) : segment))
    .join('/')

type WithTicketProps = {
  route: Route
  params?: Record<string, number | string>
  ticket: string
}

// `route`'s path with a media ticket in `?t=`, as the media plane is asked for it.
export const withTicket = ({ route, params, ticket }: WithTicketProps): string =>
  `${pathOf({ route, params })}?${MEDIA_TICKET_PARAM}=${ticket}`

// The session the first video playlist URI in `text` names, or '' when it names none.
export const hlsSessionIn = (text: string): string => {
  const pattern = HLS_PATHS.video
    .replace('.', '\\.')
    .replace(`:${HLS_PARAMS.id}`, '\\d+')
    .replace(`:${HLS_PARAMS.session}`, '([A-Za-z0-9_-]+)')
  return new RegExp(pattern).exec(text)?.[1] ?? ''
}

// Who a request comes from, by the account its token names, or none.
export const CALLER_KINDS = {
  anonymous: 'anonymous',
  unverified: 'unverified',
  pending: 'pending',
  revoked: 'revoked',
  suspended: 'suspended',
  member: 'member',
  guest: 'guest',
  owner: 'owner',
} as const

export type CallerKind = (typeof CALLER_KINDS)[keyof typeof CALLER_KINDS]

// How a caller's token travels: the Authorization header, or the web's session cookie.
export const TOKEN_CARRIERS = { bearer: 'bearer', cookie: 'cookie' } as const

const CALLER_IDS = {
  [CALLER_KINDS.unverified]: AUTH_TEST_IDS.missing,
  [CALLER_KINDS.pending]: AUTH_TEST_IDS.pending,
  [CALLER_KINDS.revoked]: AUTH_TEST_IDS.revoked,
  [CALLER_KINDS.suspended]: AUTH_TEST_IDS.suspended,
  [CALLER_KINDS.member]: AUTH_TEST_IDS.friend,
  [CALLER_KINDS.guest]: AUTH_TEST_IDS.guest,
  [CALLER_KINDS.owner]: AUTH_TEST_IDS.owner,
} as const

type AuthFixture = Awaited<ReturnType<typeof authFixture>>

type HeadersForProps = {
  fixture: AuthFixture
  caller: CallerKind
  via: (typeof TOKEN_CARRIERS)[keyof typeof TOKEN_CARRIERS]
}

// The headers `caller` sends, with a freshly minted token carried `via` Bearer or the cookie.
export const headersFor = async ({
  fixture,
  caller,
  via,
}: HeadersForProps): Promise<Record<string, string>> => {
  if (caller === CALLER_KINDS.anonymous) return {}
  const token = await fixture.mint({ id: CALLER_IDS[caller] })
  return via === TOKEN_CARRIERS.bearer
    ? bearerHeaders({ token })
    : { [AUTH_HEADERS.cookie]: authCookie({ token }) }
}

// An injected response, as far as `outcomeOf` reads it.
type Answered = {
  statusCode: number
  headers: Record<string, unknown>
  body: string
  json: () => unknown
}

type OutcomeOfProps = {
  response: Answered
}

// What a response says about who may have it: its status, its refusal, and how it may be cached.
export const outcomeOf = ({
  response,
}: OutcomeOfProps): {
  status: number
  reason: string | null
  isVariedByAccount: boolean
  isNoStore: boolean
} => {
  const isJson = String(response.headers[HEADERS.contentType] ?? '').startsWith(CONTENT_TYPES.json)
  const body: unknown = isJson && response.body !== '' ? response.json() : null
  const vary = String(response.headers[HEADERS.vary] ?? '')
  return {
    status: response.statusCode,
    reason: isAuthRefusal(body) ? body.reason : null,
    isVariedByAccount:
      vary.includes(AUTH_HEADERS.authorization) && vary.includes(AUTH_HEADERS.cookie),
    isNoStore: response.headers[HEADERS.cacheControl] === CACHE_POLICIES.noStore,
  }
}

// The movies library `createEnforcedApp` makes.
const LIBRARY_NAME = 'Enforced'

const MATRIX = { id: 603, title: 'The Matrix', released: '1999-03-31' } as const

const ANDOR: FakeShow = {
  id: 83867,
  title: 'Andor',
  first: '2022-09-21',
  seasons: {
    1: [
      { number: 1, title: 'Kassa', aired: '2022-09-21' },
      { number: 2, title: 'That Would Be Me', aired: '2022-09-21' },
    ],
  },
}

// What the fake TMDB knows: The Matrix, and the first two episodes of Andor.
export const ENFORCED_TITLES = { movies: [MATRIX], shows: [ANDOR] }

type CreateEnforcedAppProps = {
  root: string
  fixture: AuthFixture
  libraryPin?: string | null
  // RAVEN_MEDIA_SECRET, for a test that needs a legacy ticket to offer.
  mediaSecret?: Buffer | null
  // RAVEN_MEDIA_ORIGINS, as the server reads them.
  mediaOrigins?: readonly MediaOrigin[]
  // How often open SSE and media responses are checked again; a minute when left out.
  accessRecheckMs?: number
  // How long The Matrix runs, for a test that saves a spot further in than a second.
  movieSeconds?: number
  // Answers for ListenBrainz and Last.fm, and the Last.fm keys the server holds, for the scrobbling tests.
  scrobbling?: { fetch: OutboundFetch; lastFm: LastFmKeys | null }
  // How long a membership answer is reused; 5 s when left out.
  membershipTtlMs?: number
}

type ScrobblingOrTmdbProps = { scrobbling: OutboundFetch; tmdb: OutboundFetch }

// The fake TMDB, with the scrobbling services' calls sent to their own fakes.
const scrobblingOrTmdb =
  ({ scrobbling, tmdb }: ScrobblingOrTmdbProps): OutboundFetch =>
  (request) =>
    request.url.startsWith(LISTENBRAINZ_API) || request.url === LASTFM_API
      ? scrobbling(request)
      : tmdb(request)

/**
 * A server with accounts `ready`, on which the owner has made and scanned
 * one movies library holding The Matrix, matched against a fake TMDB. The
 * owner manages by Bearer alone; no admin cookie is involved.
 */
export const createEnforcedApp = async ({
  root,
  fixture,
  libraryPin = null,
  mediaSecret = null,
  mediaOrigins = [],
  accessRecheckMs,
  movieSeconds = 1,
  scrobbling,
  membershipTtlMs,
}: CreateEnforcedAppProps): Promise<{
  app: NestFastifyApplication
  mediaDir: string
  ownerApi: ApiClient
  ids: { library: number; video: number; item: number | null }
}> => {
  const mediaDir = join(root, 'media')
  await encodeClip({ path: join(mediaDir, 'The Matrix (1999).mp4'), seconds: movieSeconds })
  const base = testConfig({ dataDir: join(root, 'data'), mediaDir })
  const app = await createApp({
    config: {
      ...base,
      mediaPlane: { ...base.mediaPlane, origins: [...mediaOrigins], secret: mediaSecret },
      auth: AUTH_TEST_CONFIG,
      libraryPin,
      tmdbApiToken: 'test-token',
      lastFm: scrobbling?.lastFm ?? null,
    },
    authKeys: fixture.keys,
    authFetch: fixture.fetcher,
    outboundFetch: scrobbling
      ? scrobblingOrTmdb({ scrobbling: scrobbling.fetch, tmdb: fakeTmdb(ENFORCED_TITLES).fetch })
      : fakeTmdb(ENFORCED_TITLES).fetch,
    quiet: true,
    watch: NOT_WATCHING,
    accessRecheckMs,
    membershipTtlMs,
  })
  await app.init()
  await app.getHttpAdapter().getInstance().ready()
  const ownerToken = await fixture.mint({ id: AUTH_TEST_IDS.owner })
  const ownerApi = createApiClient({
    fetch: injectFetch({ app }),
    accessToken: () => ownerToken,
  })
  const library = await ownerApi.createLibrary({
    name: LIBRARY_NAME,
    paths: [mediaDir],
    settings: { kind: LIBRARY_KINDS.movies },
  })
  await app.get(ScannerService).whenIdle(library.id)
  await app.get(MetadataService).whenIdle()
  await app.get(ThumbnailService).whenIdle()
  const video = (await ownerApi.listMedia({ libraryId: library.id }))[0]
  if (video === undefined) throw new Error('The enforced library scanned no video')
  const item =
    app.get(MetadataRepository).find({ type: ITEM_TYPES.movie, tmdbId: String(MATRIX.id) })?.id ??
    null
  return { app, mediaDir, ownerApi, ids: { library: library.id, video: video.id, item } }
}

// Where `addShow` finds Andor's season, and its two episodes in order.
export type ShowIds = { library: number; show: number; season: number; episodes: [number, number] }

type AddShowProps = {
  root: string
  enforced: Pick<Awaited<ReturnType<typeof createEnforcedApp>>, 'app' | 'ownerApi'>
}

/**
 * Adds a shows library holding the first two episodes of Andor, matched
 * against the fake TMDB, to a server `createEnforcedApp` made. It is a
 * separate step because the other suites count the one library that
 * function leaves.
 */
export const addShow = async ({ root, enforced }: AddShowProps): Promise<ShowIds> => {
  const { app, ownerApi } = enforced
  const showsDir = join(root, 'shows')
  const season = join(showsDir, 'Andor (2022)', 'Season 01')
  const first = join(season, 'Andor - S01E01 - Kassa.mp4')
  await encodeClip({ path: first, seconds: 1 })
  await copyFile(first, join(season, 'Andor - S01E02 - That Would Be Me.mp4'))
  const library = await ownerApi.createLibrary({
    name: 'Shows',
    paths: [showsDir],
    settings: { kind: LIBRARY_KINDS.shows },
  })
  await app.get(ScannerService).whenIdle(library.id)
  await app.get(MetadataService).whenIdle()
  await app.get(ThumbnailService).whenIdle()
  const { shows } = await ownerApi.listShows({ libraryId: library.id })
  const [entry] = shows
  if (entry === undefined) throw new Error('The enforced shows library matched no show')
  const [firstSeason] = (await ownerApi.getItem(entry.show.id)).children
  const [one, two] = (await ownerApi.listMedia({ libraryId: library.id }))
    .toSorted((a, b) => a.fileName.localeCompare(b.fileName))
    .map(({ id }) => id)
  if (firstSeason === undefined || one === undefined || two === undefined) {
    throw new Error('The enforced shows library did not match Andor and its two episodes')
  }
  return { library: library.id, show: entry.show.id, season: firstSeason.id, episodes: [one, two] }
}

// Where `addMusic` finds its one album, the album's artist and its two tracks.
export type MusicIds = {
  library: number
  album: number
  artist: number
  tracks: [number, number]
}

type AddMusicProps = {
  root: string
  enforced: Pick<Awaited<ReturnType<typeof createEnforcedApp>>, 'app' | 'ownerApi'>
}

/**
 * Adds a music library holding one album of two tagged tracks to a server
 * `createEnforcedApp` made, for the per-account playlists and favourites.
 * A separate step for the same reason as `addShow`.
 */
export const addMusic = async ({ root, enforced }: AddMusicProps): Promise<MusicIds> => {
  const { app, ownerApi } = enforced
  const album = join(root, 'music', 'Radiohead', 'OK Computer')
  const tags = { artist: 'Radiohead', album: 'OK Computer', album_artist: 'Radiohead' }
  await encodeTrack({
    path: join(album, '01 Airbag.mp3'),
    tags: { ...tags, title: 'Airbag', track: '1' },
  })
  await encodeTrack({
    path: join(album, '02 Paranoid Android.mp3'),
    tags: { ...tags, title: 'Paranoid Android', track: '2' },
  })
  const library = await ownerApi.createLibrary({
    name: 'Music',
    paths: [join(root, 'music')],
    settings: { kind: LIBRARY_KINDS.music },
  })
  await app.get(ScannerService).whenIdle(library.id)
  await app.get(MetadataService).whenIdle()
  const [summary] = await ownerApi.listAlbums({ libraryId: library.id })
  const details = summary === undefined ? null : await ownerApi.getAlbum(summary.id)
  const [first, second] = details?.tracks ?? []
  const [artist] = summary?.artists ?? []
  if (details === null || first === undefined || second === undefined || artist === undefined) {
    throw new Error('The enforced music library did not file its album')
  }
  return {
    library: library.id,
    album: details.album.id,
    artist: artist.id,
    tracks: [first.id, second.id],
  }
}

// The movies library's two extras: a file no movie matches, and a second file of The Matrix.
export type LeftoverIds = { unmatched: number; duplicate: number }

const LEFTOVER_FILES = {
  unmatched: 'Zzxq Qwvb Unmatchable.mp4',
  duplicate: 'The Matrix (1999) Final Cut.mp4',
} as const

type AddLeftoversProps = {
  enforced: Pick<
    Awaited<ReturnType<typeof createEnforcedApp>>,
    'app' | 'mediaDir' | 'ownerApi' | 'ids'
  >
}

/**
 * Adds to the movies library `createEnforcedApp` made a file the fake TMDB
 * cannot match and a second file of The Matrix, so Not matched and Duplicates
 * have something to list. A separate step for the same reason as `addShow`.
 */
export const addLeftovers = async ({ enforced }: AddLeftoversProps): Promise<LeftoverIds> => {
  const { app, mediaDir, ownerApi, ids } = enforced
  const matrix = join(mediaDir, 'The Matrix (1999).mp4')
  await Promise.all(
    Object.values(LEFTOVER_FILES).map((name) => copyFile(matrix, join(mediaDir, name))),
  )
  await ownerApi.scanLibrary(ids.library)
  await app.get(ScannerService).whenIdle(ids.library)
  await app.get(MetadataService).whenIdle()
  await app.get(ThumbnailService).whenIdle()
  const unmatched = (await ownerApi.listUnmatched(ids.library)).find(
    ({ fileName }) => fileName === LEFTOVER_FILES.unmatched,
  )
  const duplicate = (await ownerApi.listDuplicates(ids.library))
    .flatMap(({ cards }) => cards.flatMap(({ files }) => files))
    .find(({ media }) => media.fileName === LEFTOVER_FILES.duplicate)
  if (unmatched === undefined || duplicate === undefined) {
    throw new Error('The enforced movies library did not list its extra files')
  }
  return { unmatched: unmatched.id, duplicate: duplicate.media.id }
}

/**
 * Two days: a token that outlives every jump of a test's clock and every
 * unlock, so no recheck ends what it opened for want of a live one.
 */
export const LONG_TOKEN_SECONDS = 2 * 24 * 60 * 60

type Enforced = Awaited<ReturnType<typeof createEnforcedApp>>

type MintedTicketProps = {
  app: NestFastifyApplication
  route?: typeof ROUTES.accountTicket | typeof ROUTES.mediaTicket
  id: number
  headers: Record<string, string>
}

// The ticket `route` mints for media `id` with `headers`: an account ticket, or the legacy one.
export const mintedTicket = async ({
  app,
  route = ROUTES.accountTicket,
  id,
  headers,
}: MintedTicketProps): Promise<string> => {
  const response = await app.inject({
    method: route.method,
    url: pathOf({ route, params: { id } }),
    headers,
  })
  const body: unknown = response.json()
  if (!isMediaTicket(body)) throw new Error('No ticket was minted')
  return body.ticket
}

type DownloadPermitsForProps = {
  app: NestFastifyApplication
  mediaIds: readonly number[]
  headers: Record<string, string>
}

// The download permits `headers` are given for `mediaIds`.
export const downloadPermitsFor = async ({
  app,
  mediaIds,
  headers,
}: DownloadPermitsForProps): Promise<DownloadPermit[]> => {
  const response = await app.inject({
    method: ROUTES.downloadPermits.method,
    url: ROUTES.downloadPermits.path,
    headers,
    payload: { mediaIds },
  })
  const body: unknown = response.json()
  if (!isDownloadPermits(body)) throw new Error('No permits were answered')
  return body.permits
}

type PermitHeaderForProps = {
  app: NestFastifyApplication
  mediaId: number
  headers: Record<string, string>
}

// The one header a download of `mediaId` adds to its calls: a permit asked for with `headers`.
export const permitHeaderFor = async ({
  app,
  mediaId,
  headers,
}: PermitHeaderForProps): Promise<Record<string, string>> => {
  const [permit] = await downloadPermitsFor({ app, mediaIds: [mediaId], headers })
  if (permit === undefined) throw new Error('No permit was given')
  return { [DOWNLOAD_PERMIT_HEADER]: permit.token }
}

type PinMovesProps = {
  enforced: Pick<Enforced, 'app' | 'mediaDir' | 'ids'>
  fixture: AuthFixture
  pin: string
}

/**
 * The PIN's moves on a server `createEnforcedApp` made with `libraryPin`
 * `pin`: unlocking it, locking it again as the Lock button does, and
 * locking or opening the movies library past it as the owner.
 */
export const pinMoves = ({ enforced, fixture, pin }: PinMovesProps) => {
  const { app } = enforced
  type AnsweredProps = { response: { statusCode: number }; what: string }

  const answered = ({ response, what }: AnsweredProps) => {
    if (response.statusCode !== 200) throw new Error(`${what} answered ${response.statusCode}`)
  }

  type UnlockProps = { headers: Record<string, string> }

  // `headers` with the unlock cookie the PIN earns them, and when that unlock lapses.
  const unlock = async ({ headers }: UnlockProps) => {
    const response = await app.inject({
      method: ROUTES.unlock.method,
      url: ROUTES.unlock.path,
      headers,
      payload: { pin },
    })
    answered({ response, what: 'The unlock' })
    const cookie = cookieSet(response)
    const [, value = ''] = cookie.split('=')
    const [expires = ''] = value.split('.')
    return { headers: { ...headers, [AUTH_HEADERS.cookie]: cookie }, lapsesAt: Number(expires) }
  }

  type RelockProps = { headers: Record<string, string> }

  // Locks the PIN again with `headers`, as the Lock button does.
  const relock = async ({ headers }: RelockProps): Promise<void> => {
    const response = await app.inject({
      method: ROUTES.relock.method,
      url: ROUTES.relock.path,
      headers,
    })
    answered({ response, what: 'The relock' })
  }

  type SetLockedProps = { isLocked: boolean }

  // Locks or opens the movies library as the owner, past the PIN, as its settings are changed.
  const setLocked = async ({ isLocked }: SetLockedProps): Promise<void> => {
    const bearer = await headersFor({
      fixture,
      caller: CALLER_KINDS.owner,
      via: TOKEN_CARRIERS.bearer,
    })
    const response = await app.inject({
      method: ROUTES.updateLibrary.method,
      url: pathOf({ route: ROUTES.updateLibrary, params: { id: enforced.ids.library } }),
      headers: (await unlock({ headers: bearer })).headers,
      payload: {
        name: LIBRARY_NAME,
        paths: [enforced.mediaDir],
        settings: { kind: LIBRARY_KINDS.movies, locked: isLocked },
      },
    })
    answered({ response, what: 'The library' })
  }

  return { unlock, relock, setLocked }
}
