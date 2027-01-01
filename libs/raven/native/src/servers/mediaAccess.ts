import {
  ACCESS_REFUSALS,
  type HlsWarm,
  HTTP_METHODS,
  type AudioBitrate,
  type ApiClient,
  MEDIA_ORIGIN_KINDS,
  MEDIA_TICKET_PARAM,
  type MaxHeight,
  type MediaAccess,
  type TicketedOrigin,
  type MediaItem,
  type MediaOrigin,
  PLAYBACK_MODES,
  type PlaybackMode,
  type PlayNetwork,
  AT_HOME,
  asDownloadUrl,
  STREAM_QUALITIES,
  type StreamQuality,
  type AccessRefusal,
  isStreamQuality,
  pathWithQuery,
  type WarmAsk,
  warmLedgerFor,
} from '@raven/core'

import { checkAppCall } from '@/servers/allowlist'
import type { ServerCookies } from '@/servers/cookieJar'
import { accessRefusal } from '@/servers/mediaRefusals'
import { type ProbeFetch, type WatchNetwork, originPickerFor } from '@/servers/originPick'
import { cookieHeadersFor } from '@/servers/serverHeaders'
import type { AppServer } from '@/servers/serverList'
import { TICKET_READS, type TicketRead, askTicket, ticketCacheFor } from '@/servers/ticketCache'

// What the native player is given: the address it loads and the headers it sends with each request.
type PlayerSource = { uri: string; headers: Record<string, string> }

export type SourceOutcome = { ok: true; source: PlayerSource } | AccessRefusal

// A sidecar subtitle file beside a video: the track it is, and where its WebVTT is read from.
export type SidecarSource = { trackId: string; uri: string }

type SidecarsRequest = { mediaId: number; trackIds: readonly string[] }

// A video to play and how: direct is the file itself, remux and transcode the HLS master playlist.
export type SourceRequest = {
  media: Pick<MediaItem, 'id'>
  mode: PlaybackMode
  audio: number | null
  // A transcode's picture subtitle to burn into the picture, by track id; null for none.
  burn: string | null
  /**
   * The size the viewer picked for a transcode, asked in place of the away cap's; null or left
   * out for none, when a transcode away from home still asks the cap's.
   */
  quality?: StreamQuality | null
  /**
   * The size the viewer's own video quality holds the file to, which a transcode asks where none
   * was picked; away from home, the away cap's where that is the smaller. Null or left out for none.
   */
  preferred?: StreamQuality | null
  /**
   * Where the player opens a stream, in seconds; null or left out for its start. A remux's or a
   * transcode's session converts from there first, so a resume never waits on the opening.
   */
  start?: number | null
}

/**
 * The size a transcode away from home asks for. The server takes no height, only one of
 * `STREAM_QUALITIES`, and sizes only a transcode (a remux copies the video). The cap is there to
 * save data, so it is the size at that height with the fewest bits, never more than the server's
 * own quality setting would spend. A cap no size is as tall as (4K: the sizes stop at 1080p) asks
 * for none, and the server's own settings stand.
 */
const awayQualityOf = (maxHeight: MaxHeight): StreamQuality | null =>
  isStreamQuality.values
    .filter((key) => STREAM_QUALITIES[key].height === maxHeight)
    .toSorted((a, b) => STREAM_QUALITIES[a].bitrate - STREAM_QUALITIES[b].bitrate)[0] ?? null

type AwayCappedProps = { preferred: StreamQuality | null; maxHeight: MaxHeight }

/**
 * The size a transcode nobody picked a size for asks away from home: the viewer's preferred one or
 * the away cap's, whichever spends fewer bits; null where neither names one.
 */
export const awayCappedQualityOf = ({
  preferred,
  maxHeight,
}: AwayCappedProps): StreamQuality | null => {
  const capped = awayQualityOf(maxHeight)
  if (preferred === null || capped === null) return preferred ?? capped
  return STREAM_QUALITIES[preferred].bitrate < STREAM_QUALITIES[capped].bitrate ? preferred : capped
}

// A track to play: the file itself (`kbps` null), or the server's AAC transcode of it at `kbps`.
type TrackRequest = { mediaId: number; kbps: AudioBitrate | null }

// Which bytes a download fetches: a video's file, a track, or the server's MP4 copy of a video.
export const DOWNLOAD_SOURCES = { file: 'file', track: 'track', copy: 'copy' } as const

export type DownloadAsk =
  | { kind: typeof DOWNLOAD_SOURCES.file; mediaId: number }
  | ({ kind: typeof DOWNLOAD_SOURCES.track } & TrackRequest)
  | {
      kind: typeof DOWNLOAD_SOURCES.copy
      mediaId: number
      // Has the server hold the request until a copy still being made is ready, then send it.
      shouldWait: boolean
    }

type DownloadSourceRequest = {
  ask: DownloadAsk
  // Who asks for the ticket: the download's own client, which may carry its permit past the lock.
  api: Pick<ApiClient, 'getMediaTicket'>
}

export type MediaSources = {
  source: (request: SourceRequest) => Promise<SourceOutcome>
  /**
   * Where a video's sidecar subtitles are read from, whole, by the origin and ticket its picture
   * is, for a player that loads them beside the file: asked with each source, so their ticket
   * is as fresh as its. Never rejects: what cannot be addressed is left out.
   */
  sidecars: (request: SidecarsRequest) => Promise<readonly SidecarSource[]>
  /**
   * Where a track plays from: the server's own address, by ticket or cookie as a
   * video from there is, with no origin probed or picked, so it never waits on one.
   */
  trackSource: (request: TrackRequest) => Promise<SourceOutcome>
  /**
   * Where a download's bytes come from: a video's file or MP4 copy from the origin its picture
   * plays from, a track from the server's own address. Its ticket is always asked anew, never one
   * held for playing: a download may start minutes after it asks, and its ticket may carry a
   * permit no other may.
   */
  downloadSource: (request: DownloadSourceRequest) => Promise<SourceOutcome>
  /**
   * Where a video's subtitles are fetched from and the ticket they carry, as its picture is: a
   * media route takes a ticket, never the account's Bearer. Null where the server hands out no
   * ticket, or refuses one.
   */
  subtitleAccess: (mediaId: number) => Promise<TicketedOrigin | null>
  /**
   * Where a video would play from now, for the plan to read before its first source is asked
   * for: the kind of origin its picture plays from, by the same pick and ticket, and the server's
   * word on remote play. Never rejects: what it cannot read is the server's own address at home.
   */
  networkFor: (mediaId: number) => Promise<PlayNetwork>
  /**
   * Readies a video to play as `request` asks, the first source a player would ask for: its
   * origin and ticket are read, and a remux or a transcode has the server open its session and
   * start converting, held for the player whose `source` asks the same within
   * core's `WARM_CLAIM_MS`. Never rejects: a warm-up that fails leaves the player to start as ever.
   */
  warm: (request: SourceRequest) => Promise<void>
  // Stops watching the network.
  close: () => void
}

// Opens a master playlist, as a warm-up asks the server to start its session; its playlist is not read.
type OpenMaster = (source: PlayerSource) => Promise<void>

type WarmAskOfProps = { request: SourceRequest }

// What a source request asks of the server, as a warm-up and its claim compare it.
const warmAskOf = ({
  request: { media, mode, audio, burn, quality = null, preferred = null, start = null },
}: WarmAskOfProps): WarmAsk => ({
  mediaId: media.id,
  mode,
  audio,
  burn,
  quality: quality ?? preferred,
  start: start ?? 0,
})

// The ways one piece of media is reached: `accessFrom`'s answer, a video's shared by its picture and its subtitles.
const ACCESS_WAYS = {
  origin: 'origin',
  ownAddress: 'ownAddress',
  cookies: 'cookies',
  refused: 'refused',
} as const

type Access =
  | ({ kind: typeof ACCESS_WAYS.origin } & MediaAccess)
  | { kind: typeof ACCESS_WAYS.ownAddress; ticket: string }
  | { kind: typeof ACCESS_WAYS.cookies }
  | { kind: typeof ACCESS_WAYS.refused; refusal: AccessRefusal }

type TicketedSourceProps = { uri: string }

// A source that carries its ticket in its address: no header, and only a call the app may make.
const ticketedSource = ({ uri }: TicketedSourceProps): SourceOutcome => {
  checkAppCall({ method: HTTP_METHODS.get, url: uri })
  return { ok: true, source: { uri, headers: {} } }
}

type DownloadFileUrlProps = { ask: DownloadAsk; access: MediaAccess | null }

type WithTicketProps = { uri: string; ticket: string }

// `uri` carrying `ticket`, as core's media URLs carry one: the last of its query.
const withTicket = ({ uri, ticket }: WithTicketProps): string =>
  pathWithQuery({ path: uri, query: { [MEDIA_TICKET_PARAM]: ticket } })

type MediaAccessForProps = {
  api: ApiClient
  server: AppServer
  now: () => number
  probe: ProbeFetch
  readCookies: () => Promise<ServerCookies>
  // The account's token, sent beside the cookies when the app plays from the server's own address.
  readAccessToken?: () => string | null
  watchNetwork: WatchNetwork
  awayMaxHeight: () => MaxHeight
  // How a warm-up opens a master; left out where nothing warms (music), when a warm-up reads only the origin and ticket.
  openMaster?: OpenMaster
  // A warm-up's key; random unless a test names one.
  warmKey?: () => string
}

/**
 * Where one server's videos play from, for the native players. The origin `originPickerFor`
 * picks plays by the ticket `ticketCacheFor` holds for the video. A server that lists no origin, has none answering, or hands
 * out no ticket (the 503 of one without `RAVEN_MEDIA_SECRET`) plays from its own address with
 * its cookies as headers, which `cookieHeadersFor` gives only to its own API. A transcode from
 * the `public` origin, away from home, asks for the size `awayMaxHeight` reads at the moment,
 * Settings' cap, or the viewer's preferred size where that is smaller (`awayCappedQualityOf`);
 * unless the viewer picked a size (`SourceRequest['quality']`), which it asks wherever it plays; the server holds every transcode away from home to its remote limit itself.
 * `networkFor` tells the plan where the play is. A track never goes through the pick:
 * `trackSource` plays from the server's own address at home and away alike, so music never waits
 * on a probe. A signed-in account (`readAccessToken`) that has no origin to play from plays from
 * the server's own address by its ticket, never by its Bearer, and a ticket the server refuses
 * it (`401`, `403`) is the account's refusal in core's words. Nothing here logs: a ticket is
 * only ever in the source's address.
 */
export const mediaAccessFor = ({
  api,
  server,
  now,
  probe,
  readCookies,
  readAccessToken = () => null,
  watchNetwork,
  awayMaxHeight,
  openMaster = async () => undefined,
  warmKey,
}: MediaAccessForProps): MediaSources => {
  const { pickOf, close } = originPickerFor({ api, probe, watchNetwork })
  const ticketFor = ticketCacheFor({ api, server, now })
  const warmUps = warmLedgerFor({ now, newKey: warmKey })

  type TranscodeQualityOfProps = {
    access: MediaAccess | null
    preferred: StreamQuality | null
  }

  // The size of a transcode nobody picked one for: the viewer's preferred one or the server's, capped from the `public` origin.
  const transcodeQualityOf = ({
    access,
    preferred,
  }: TranscodeQualityOfProps): StreamQuality | null =>
    access !== null && access.origin.kind === MEDIA_ORIGIN_KINDS.public
      ? awayCappedQualityOf({ preferred, maxHeight: awayMaxHeight() })
      : preferred

  // The address one piece of media is at, on the origin `access` names or on the server's own.
  type UriOf = (access: MediaAccess | null) => string

  type UriForProps = {
    request: SourceRequest
    access: MediaAccess | null
    // The warm-up the master holds a session for, or claims; null for neither.
    warm?: HlsWarm | null
  }

  const uriFor = ({
    request: { media, mode, audio, burn, quality = null, preferred = null, start = null },
    access,
    warm = null,
  }: UriForProps): string => {
    switch (mode) {
      case PLAYBACK_MODES.direct:
        return api.fileUrl({ id: media.id, access })
      case PLAYBACK_MODES.remux:
        return api.hlsUrl({ id: media.id, mode, audio, quality: null, access, start, warm })
      case PLAYBACK_MODES.transcode:
        return api.hlsUrl({
          id: media.id,
          mode,
          audio,
          quality: quality ?? transcodeQualityOf({ access, preferred }),
          access,
          burn,
          start,
          warm,
        })
      default: {
        const unreachable: never = mode
        return unreachable
      }
    }
  }

  const trackUriOf =
    ({ mediaId, kbps }: TrackRequest): UriOf =>
    (access) =>
      kbps === null
        ? api.fileUrl({ id: mediaId, access })
        : api.transcodeUrl({ mediaId, kbps, access })

  const downloadFileUrl = ({ ask, access }: DownloadFileUrlProps): string => {
    switch (ask.kind) {
      case DOWNLOAD_SOURCES.file:
        return api.fileUrl({ id: ask.mediaId, access })
      case DOWNLOAD_SOURCES.track:
        return trackUriOf(ask)(access)
      case DOWNLOAD_SOURCES.copy:
        return api.deviceDownloadFileUrl({ id: ask.mediaId, access, shouldWait: ask.shouldWait })
      default: {
        const unreachable: never = ask
        return unreachable
      }
    }
  }

  const cookieSource = async (uriOf: UriOf): Promise<SourceOutcome> => {
    const uri = uriOf(null)
    const headers = cookieHeadersFor({
      server,
      cookies: await readCookies(),
      accessToken: readAccessToken(),
    })(uri)
    return { ok: true, source: { uri, headers } }
  }

  type AccessFromProps = { read: TicketRead; origin: MediaOrigin | null }

  /**
   * How one piece of media is reached with the ticket read for it: from `origin`, by ticket; with
   * none, a signed-in account from the server's own address by its ticket, never by its Bearer
   * (the native player sends that header as it was, and the token ends within the hour while a
   * film runs longer); a server that hands out no ticket, or has no account signed in there, by
   * its cookie; or refused.
   */
  const accessFrom = ({ read, origin }: AccessFromProps): Access => {
    switch (read.kind) {
      case TICKET_READS.refused:
        return { kind: ACCESS_WAYS.refused, refusal: read.refusal }
      case TICKET_READS.off:
        return { kind: ACCESS_WAYS.cookies }
      case TICKET_READS.issued: {
        if (origin !== null) return { kind: ACCESS_WAYS.origin, origin, ticket: read.ticket }
        return readAccessToken() === null
          ? { kind: ACCESS_WAYS.cookies }
          : { kind: ACCESS_WAYS.ownAddress, ticket: read.ticket }
      }
      default: {
        const unreachable: never = read
        return unreachable
      }
    }
  }

  // How one video is reached, decided once for its picture and its subtitles alike: from the origin picked.
  const accessOf = async (mediaId: number): Promise<Access> => {
    const [{ origin }, read] = await Promise.all([pickOf(), ticketFor(mediaId)])
    return accessFrom({ read, origin })
  }

  /**
   * How a track is reached: always the server's own address, the one the app's every other call
   * goes to, at home and away alike. No origin is listed, probed or picked for it, so a track
   * never waits on an origin that is out of reach.
   */
  const trackAccessOf = async (mediaId: number): Promise<Access> =>
    accessFrom({ read: await ticketFor(mediaId), origin: null })

  /**
   * How a download's media is reached; a track's, with no origin picked. By a ticket of its own
   * wherever the server hands one out, accounts or none: the cookie's unlock ends as the library
   * locks, and the ticket goes on opening the file.
   */
  const downloadAccessOf = async ({ ask, api: asker }: DownloadSourceRequest): Promise<Access> => {
    const [{ origin }, read] = await Promise.all([
      ask.kind === DOWNLOAD_SOURCES.track ? { origin: null } : pickOf(),
      askTicket({ api: asker, server, mediaId: ask.mediaId }),
    ])
    if (origin === null && read.kind === TICKET_READS.issued) {
      return { kind: ACCESS_WAYS.ownAddress, ticket: read.ticket }
    }
    return accessFrom({ read, origin })
  }

  type SourceForProps = {
    // How the media is reached: `accessOf`'s answer for a video, `trackAccessOf`'s for a track.
    reach: Promise<Access>
    uriOf: UriOf
  }

  const sourceFor = async ({ reach, uriOf }: SourceForProps): Promise<SourceOutcome> => {
    const access = await reach
    switch (access.kind) {
      case ACCESS_WAYS.refused:
        return access.refusal
      case ACCESS_WAYS.cookies:
        return cookieSource(uriOf)
      case ACCESS_WAYS.ownAddress:
        return ticketedSource({ uri: withTicket({ uri: uriOf(null), ticket: access.ticket }) })
      case ACCESS_WAYS.origin:
        return ticketedSource({ uri: uriOf({ origin: access.origin, ticket: access.ticket }) })
      default: {
        const unreachable: never = access
        return unreachable
      }
    }
  }

  // Where a video's subtitles are fetched from by ticket, as its picture is; null on the cookie.
  const subtitleAccess = async (mediaId: number): Promise<TicketedOrigin | null> => {
    const access = await accessOf(mediaId)
    switch (access.kind) {
      case ACCESS_WAYS.origin:
        return { origin: access.origin, ticket: access.ticket }
      case ACCESS_WAYS.ownAddress:
        return { origin: { url: server.origin }, ticket: access.ticket }
      case ACCESS_WAYS.cookies:
      case ACCESS_WAYS.refused:
        return null
      default: {
        const unreachable: never = access
        return unreachable
      }
    }
  }

  // Where a video plays from, by the same pick and ticket as its source, and what the server said of remote play.
  const networkFor = async (mediaId: number): Promise<PlayNetwork> => {
    const [access, { remote }] = await Promise.all([accessOf(mediaId), pickOf()])
    return {
      origin: access.kind === ACCESS_WAYS.origin ? { kind: access.origin.kind } : null,
      remote,
    }
  }

  /**
   * A jar that cannot be read, or an address the allowlist refuses, is an outcome like any
   * other refusal, so the player always hears back.
   */
  const outcomeOf = (props: SourceForProps): Promise<SourceOutcome> =>
    sourceFor(props).catch(() => accessRefusal({ reason: ACCESS_REFUSALS.unreachable, server }))

  const sidecarsFor = async ({
    mediaId,
    trackIds,
  }: SidecarsRequest): Promise<readonly SidecarSource[]> => {
    if (trackIds.length === 0) return []
    const access = await subtitleAccess(mediaId)
    return trackIds.map((trackId) => {
      const uri = api.sidecarSubtitlesUrl({ id: mediaId, trackId, access })
      checkAppCall({ method: HTTP_METHODS.get, url: uri })
      return { trackId, uri }
    })
  }

  const warm = async (request: SourceRequest): Promise<void> => {
    if (request.mode === PLAYBACK_MODES.direct) {
      await accessOf(request.media.id)
      return
    }
    const prepare = warmUps.prepare()
    const outcome = await outcomeOf({
      reach: accessOf(request.media.id),
      uriOf: (access) => uriFor({ request, access, warm: prepare }),
    })
    if (!outcome.ok) return
    await openMaster(outcome.source)
    warmUps.hold({ ask: warmAskOf({ request }), warm: prepare })
  }

  return {
    source: (request) => {
      const claim =
        request.mode === PLAYBACK_MODES.direct ? null : warmUps.claim(warmAskOf({ request }))
      return outcomeOf({
        reach: accessOf(request.media.id),
        uriOf: (access) => uriFor({ request, access, warm: claim }),
      })
    },
    warm: (request) => warm(request).catch(() => undefined),
    sidecars: (request) => sidecarsFor(request).catch(() => []),
    trackSource: (request) =>
      outcomeOf({ reach: trackAccessOf(request.mediaId), uriOf: trackUriOf(request) }),
    downloadSource: (request) =>
      outcomeOf({
        reach: downloadAccessOf(request),
        uriOf: (access) => asDownloadUrl(downloadFileUrl({ ask: request.ask, access })),
      }),
    subtitleAccess: (mediaId) => subtitleAccess(mediaId).catch(() => null),
    networkFor: (mediaId) => networkFor(mediaId).catch(() => AT_HOME),
    close,
  }
}
