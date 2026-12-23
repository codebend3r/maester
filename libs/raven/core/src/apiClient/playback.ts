import { type MediaAccess, type TicketedOrigin, type Transport } from '@/apiClient/transport'
import {
  AUDIO_BITRATE_PARAM,
  type AudioBitrate,
  DEFAULT_DEVICE_DOWNLOAD_VARIANT,
  DEVICE_DOWNLOAD_PARAMS,
  DEVICE_DOWNLOAD_VARIANT_PARAM,
  DEVICE_DOWNLOAD_WAIT,
  type DeviceDownloadVariant,
  HLS_PARAMS,
  type HlsWarm,
  MEDIA_PROBE_BYTES,
  PING_BYTES_PARAM,
  isPictureCues,
  type MediaOrigin,
  type PictureCue,
  type StreamMode,
  type StreamQuality,
  type SubtitleCue,
} from '@/contract'
import { toQueryString } from '@/query'
import { ROUTES, pathFor } from '@/routes'
import { parseWebVtt } from '@/subtitles'

type FileUrlProps = { id: number; access?: MediaAccess | null }

type DeviceDownloadFileUrlProps = FileUrlProps & {
  // Which copy to ask for; the picture's own, in an MP4, when none is named.
  variant?: DeviceDownloadVariant
  // Whether the server holds the request until a copy still being made is whole.
  shouldWait?: boolean
}

// The query that names a copy: nothing for the default, so a server from before `sdr` reads it the same.
const variantQuery = (variant: DeviceDownloadVariant): Record<string, string> =>
  variant === DEFAULT_DEVICE_DOWNLOAD_VARIANT ? {} : { [DEVICE_DOWNLOAD_VARIANT_PARAM]: variant }

type TranscodeUrlProps = {
  mediaId: number
  kbps: AudioBitrate
  // The origin it plays from and the ticket that opens it; null on this server's own, by its cookie.
  access?: TicketedOrigin | null
}

type PingUrlProps = {
  origin: MediaOrigin
  bytes?: number
}

type GetSubtitlesProps = {
  id: number
  trackId: string
  window?: number
  access?: TicketedOrigin | null
}

type SidecarSubtitlesUrlProps = Omit<GetSubtitlesProps, 'window'>

type SubtitlesPathOfProps = Pick<GetSubtitlesProps, 'id' | 'trackId'>

// The route one subtitle track's WebVTT is read from.
const subtitlesPathOf = ({ id, trackId }: SubtitlesPathOfProps): string =>
  pathFor({ path: ROUTES.subtitles.path, params: { id, trackId } })

type HlsUrlProps = {
  id: number
  mode: StreamMode
  audio: number | null
  quality: StreamQuality | null
  access: MediaAccess | null
  // A transcode's picture subtitle to burn into the picture, by track id; null for none.
  burn?: string | null
  // Where the player starts, in seconds into the stream; null or left out for its start.
  start?: number | null
  // A warm-up: `prepare` opens and holds a session under its key, `prepared` claims it; null for neither.
  warm?: HlsWarm | null
}

type StreamUrlProps = {
  id: number
  mode: StreamMode
  start: number
  audio: number | null
  quality?: StreamQuality | null
  access?: MediaAccess | null
  // A transcode's picture subtitle to burn into the picture, by track id; null for none.
  burn?: string | null
  // A warm-up: `prepare` starts the stream and holds it, `prepared` takes it; null for neither.
  warm?: HlsWarm | null
}

// The addresses a player loads, and the subtitles it reads by address rather than through the API.
export const playbackCalls = ({ url, mediaUrl, sendForText, askMedia }: Transport) => ({
  // The original file, served with byte ranges: what a player loads for direct play.
  fileUrl: ({ id, access = null }: FileUrlProps): string =>
    mediaUrl({ path: pathFor({ path: ROUTES.file.path, params: { id } }), query: {}, access }),

  // A track converted to AAC at `kbps`, served with byte ranges like the original, from `access`'s origin as `fileUrl` is.
  transcodeUrl: ({ mediaId, kbps, access = null }: TranscodeUrlProps): string =>
    mediaUrl({
      path: pathFor({ path: ROUTES.transcode.path, params: { id: mediaId } }),
      query: { [AUDIO_BITRATE_PARAM]: String(kbps) },
      access,
    }),

  // The server's finished MP4 copy of the video, with byte ranges, from `access`'s origin as `fileUrl` is.
  deviceDownloadFileUrl: ({
    id,
    access = null,
    variant = DEFAULT_DEVICE_DOWNLOAD_VARIANT,
    shouldWait = false,
  }: DeviceDownloadFileUrlProps): string =>
    mediaUrl({
      path: pathFor({
        path: ROUTES.deviceDownloadFile.path,
        params: { [DEVICE_DOWNLOAD_PARAMS.id]: id },
      }),
      query: {
        ...variantQuery(variant),
        ...(shouldWait ? { [DEVICE_DOWNLOAD_WAIT.param]: DEVICE_DOWNLOAD_WAIT.value } : {}),
      },
      access,
    }),

  // The server's event stream: `ServerEvent`s, read with `parseServerEvent`.
  eventsUrl: (): string => url(ROUTES.events.path),

  // The address of `origin`'s speed probe: `bytes` of noise, never from disk.
  pingUrl: ({ origin, bytes = MEDIA_PROBE_BYTES }: PingUrlProps): string =>
    `${origin.url}${ROUTES.ping.path}?${toQueryString({ [PING_BYTES_PARAM]: String(bytes) })}`,

  /**
   * One subtitle track's cues. Embedded tracks come a window at a time
   * (see `subtitleWindows`); sidecar files come whole and ignore `window`.
   */
  getSubtitles: async ({
    id,
    trackId,
    window = 0,
    access = null,
  }: GetSubtitlesProps): Promise<SubtitleCue[]> =>
    parseWebVtt(
      await sendForText(
        mediaUrl({
          path: subtitlesPathOf({ id, trackId }),
          query: { window: String(window) },
          access,
        }),
      ),
    ),

  /**
   * One window of a picture track's cues (see `isOverlaySubtitle`), from the route its text
   * would come from: the server answers a picture track with its pictures.
   */
  getPictureSubtitles: ({
    id,
    trackId,
    window = 0,
    access = null,
  }: GetSubtitlesProps): Promise<PictureCue[]> =>
    askMedia({
      href: mediaUrl({
        path: subtitlesPathOf({ id, trackId }),
        query: { window: String(window) },
        access,
      }),
      guard: isPictureCues,
    }),

  /**
   * Where a sidecar subtitle file is, whole, as WebVTT, for a player that reads it itself
   * beside the file it plays.
   */
  sidecarSubtitlesUrl: ({ id, trackId, access = null }: SidecarSubtitlesUrlProps): string =>
    mediaUrl({ path: subtitlesPathOf({ id, trackId }), query: {}, access }),

  /**
   * The HLS master playlist for a converted stream. It mints a session
   * that holds `mode`, `audio` and `quality`, which are read as for
   * `streamUrl`, and `start`, the whole second the player opens at, where
   * the session converts first and its playlist says to begin.
   */
  hlsUrl: ({
    id,
    mode,
    audio,
    quality,
    access,
    burn = null,
    start = null,
    warm = null,
  }: HlsUrlProps): string =>
    mediaUrl({
      path: pathFor({ path: ROUTES.hlsMaster.path, params: { [HLS_PARAMS.id]: id } }),
      query: {
        [HLS_PARAMS.mode]: mode,
        ...(audio == null ? {} : { [HLS_PARAMS.audio]: String(audio) }),
        ...(quality == null ? {} : { [HLS_PARAMS.quality]: quality }),
        ...(burn == null ? {} : { [HLS_PARAMS.burn]: burn }),
        ...(start == null || start <= 0 ? {} : { [HLS_PARAMS.start]: String(Math.floor(start)) }),
        ...(warm === null ? {} : { [HLS_PARAMS[warm.kind]]: warm.key }),
      },
      access,
    }),

  /**
   * A converted stream as fragmented MP4, starting at `start` seconds into
   * the file and stamped with file time plus `STREAM_TIME_SHIFT`. `audio`
   * picks the track by its `0:a:N` index; left out, the default plays.
   * `quality` sizes a transcode; left out, the server's settings do. A
   * `warm` of `prepare` has the server start it and answer 204, holding it
   * for the player whose first address names the key as `prepared`.
   */
  streamUrl: ({
    id,
    mode,
    start,
    audio,
    quality = null,
    access = null,
    burn = null,
    warm = null,
  }: StreamUrlProps): string =>
    mediaUrl({
      path: pathFor({ path: ROUTES.stream.path, params: { id } }),
      query: {
        mode,
        start: String(Math.max(0, Math.round(start * 1000) / 1000)),
        ...(audio == null ? {} : { audio: String(audio) }),
        ...(quality == null ? {} : { quality }),
        ...(burn == null ? {} : { [HLS_PARAMS.burn]: burn }),
        ...(warm === null ? {} : { [HLS_PARAMS[warm.kind]]: warm.key }),
      },
      access,
    }),
})
