import {
  DIRECT_PLAYS,
  type DolbyVisionConfig,
  HLS_COPY_AUDIO_CODECS,
  type MediaItem,
  PLAYBACK_MODES,
  type PlaybackMode,
  type PlaybackSettings,
  STREAM_QUALITIES,
  type StreamMode,
  type StreamQuality,
  TRANSCODINGS,
  VIDEO_RANGES,
  type VideoRange,
  isStreamQuality,
} from '@/contract'
import { isAudioContainer } from '@/media'
import { oneOf } from '@/schema'

/**
 * Asks the client whether it can decode a MIME type such as
 * `video/x-matroska; codecs="hvc1.2.4.L153.B0"`. The web app answers with
 * `HTMLVideoElement.canPlayType`; a native app answers from its own player.
 * Asking the real decoder beats any hand-kept support table: browsers keep
 * adding formats (Chrome plays Matroska now) and hardware decoders differ
 * from machine to machine.
 */
export type CanPlay = (mimeType: string) => boolean

export type DirectPlayCheck = {
  playable: boolean
  // What stands in the way, in words a viewer can act on. Empty when playable.
  problems: string[]
}

const CODEC_LABELS: Record<string, string> = {
  h264: 'H.264',
  hevc: 'HEVC',
  vp8: 'VP8',
  vp9: 'VP9',
  av1: 'AV1',
  mpeg4: 'MPEG-4',
  mpeg2video: 'MPEG-2',
  vc1: 'VC-1',
  aac: 'AAC',
  ac3: 'Dolby Digital',
  eac3: 'Dolby Digital Plus',
  truehd: 'Dolby TrueHD',
  dts: 'DTS',
  opus: 'Opus',
  flac: 'FLAC',
  mp3: 'MP3',
  vorbis: 'Vorbis',
}

// ffprobe's names for the containers the clients' play tables name.
export const CONTAINERS = { mp4: 'mp4', mov: 'mov', mkv: 'mkv', webm: 'webm' } as const

// ffprobe's `codec_name` for the video codecs the server and the clients' play tables treat apart.
export const VIDEO_CODECS = { h264: 'h264', hevc: 'hevc', av1: 'av1', vp9: 'vp9' } as const

// ffprobe's `codec_name` for the audio codecs the clients' play tables name: those HLS copies, and more.
export const AUDIO_CODECS = {
  ...HLS_COPY_AUDIO_CODECS,
  mp3: 'mp3',
  opus: 'opus',
  vorbis: 'vorbis',
  dts: 'dts',
  truehd: 'truehd',
} as const

export const codecLabel = (codec: string | null): string =>
  codec == null ? 'Unknown' : (CODEC_LABELS[codec] ?? codec.toUpperCase())

type CodecWithProfileProps = {
  codec: string | null
  profile: string | null
}

// "H.264 High", "AAC LC"; the profile alone when it names the codec already: "DTS-HD MA".
export const codecWithProfile = ({ codec, profile }: CodecWithProfileProps): string | null => {
  if (codec == null) return null
  const label = codecLabel(codec)
  if (profile == null) return label
  return profile.toLowerCase().includes(label.toLowerCase()) ? profile : `${label} ${profile}`
}

// How each range of light reads to a person.
export const VIDEO_RANGE_LABELS = {
  [VIDEO_RANGES.sdr]: 'SDR',
  [VIDEO_RANGES.hdr10]: 'HDR10',
  [VIDEO_RANGES.hlg]: 'HLG',
  [VIDEO_RANGES.dolbyVision]: 'Dolby Vision',
} as const satisfies Record<VideoRange, string>

const CONTAINER_MIME_TYPES = new Map(
  Object.entries({
    mp4: 'video/mp4',
    mov: 'video/mp4',
    '3gp': 'video/3gpp',
    webm: 'video/webm',
    mkv: 'video/x-matroska',
    ogv: 'video/ogg',
    ts: 'video/mp2t',
    m2ts: 'video/mp2t',
    avi: 'video/x-msvideo',
    wmv: 'video/x-ms-wmv',
    flv: 'video/x-flv',
    mpg: 'video/mpeg',
    mp3: 'audio/mpeg',
    m4a: 'audio/mp4',
    aac: 'audio/aac',
    flac: 'audio/flac',
    ogg: 'audio/ogg',
    opus: 'audio/ogg',
    wav: 'audio/wav',
    aiff: 'audio/aiff',
  }),
)

/**
 * The MIME type a container is served and checked as. MOV and M4V are the
 * same ISO media format as MP4, and browsers that refuse video/quicktime
 * play the bytes fine as video/mp4. An audio file's is its audio type; an
 * Opus file is Ogg inside.
 */
export const containerMimeType = (container: string): string | null =>
  CONTAINER_MIME_TYPES.get(container) ?? null

type VideoCodecStringProps = {
  codec: string
  bitDepth: number | null
}

/**
 * An RFC 6381 codec string for the video track. The profile and level are
 * representative rather than exact (the index keeps codec and bit depth, not
 * the full profile), picked high enough that a "yes" means the file will
 * really decode: High@4.0 for 8-bit H.264, Main 10@5.1 for 10-bit HEVC.
 */
export const videoCodecString = ({ codec, bitDepth }: VideoCodecStringProps): string | null => {
  const deep = (bitDepth ?? 8) > 8
  const strings: Record<string, readonly [string, string]> = {
    h264: ['avc1.640028', 'avc1.6E0028'],
    hevc: ['hvc1.1.6.L150.B0', 'hvc1.2.4.L153.B0'],
    vp8: ['vp8', 'vp8'],
    vp9: ['vp09.00.51.08', 'vp09.02.51.10'],
    av1: ['av01.0.08M.08', 'av01.0.12M.10'],
  }
  const pair = strings[codec]
  if (!pair) return null
  return pair[deep ? 1 : 0]
}

type DolbyVisionCodecStringProps = Pick<DolbyVisionConfig, 'profile' | 'level'>

// Two digits, as the Dolby Vision codec string writes a profile or a level: `05`, `13`.
const twoDigits = (value: number): string => String(value).padStart(2, '0')

/**
 * The RFC 6381 codec string for a Dolby Vision HEVC track in MP4 under the
 * `dvh1` sample entry, which HLS names to a device that decodes Dolby Vision
 * itself: `dvh1.05.06` for profile 5 level 6.
 */
export const dolbyVisionCodecString = ({ profile, level }: DolbyVisionCodecStringProps): string =>
  `dvh1.${twoDigits(profile)}.${twoDigits(level)}`

export const audioCodecString = (codec: string): string | null => {
  const strings: Record<string, string> = {
    aac: 'mp4a.40.2',
    mp3: 'mp4a.6B',
    opus: 'opus',
    vorbis: 'vorbis',
    flac: 'flac',
    alac: 'alac',
    ac3: 'ac-3',
    eac3: 'ec-3',
    dts: 'dtsc',
    truehd: 'mlpa',
  }
  return strings[codec] ?? null
}

type CheckDirectPlayProps = {
  media: MediaItem
  canPlay: CanPlay
}

/**
 * Can this client play the file exactly as it sits on disk? Container, video
 * and audio are asked about separately so a "no" can say which part is the
 * problem. A file that has not been probed yet is judged on its container
 * alone and given the benefit of the doubt.
 */
export const checkDirectPlay = ({ media, canPlay }: CheckDirectPlayProps): DirectPlayCheck => {
  const mime = containerMimeType(media.container)
  if (mime == null || !canPlay(mime)) {
    return {
      playable: false,
      problems: [`The ${media.container.toUpperCase()} container isn't supported here.`],
    }
  }

  const videoProblems = ((): string[] => {
    if (media.videoCodec == null) return []
    const codecs = videoCodecString({ codec: media.videoCodec, bitDepth: media.videoBitDepth })
    const depth = (media.videoBitDepth ?? 8) > 8 ? `${media.videoBitDepth}-bit ` : ''
    const label = `${depth}${codecLabel(media.videoCodec)} video`
    return codecs != null && canPlay(`${mime}; codecs="${codecs}"`)
      ? []
      : [`${label} isn't supported here.`]
  })()

  const audioProblems = ((): string[] => {
    if (media.audioCodec == null) return []
    const codecs = audioCodecString(media.audioCodec)
    return codecs != null && canPlay(`${mime}; codecs="${codecs}"`)
      ? []
      : [`${codecLabel(media.audioCodec)} audio isn't supported here.`]
  })()

  const problems = [...videoProblems, ...audioProblems]
  return { playable: problems.length === 0, problems }
}

/**
 * Converted streams are shifted this many seconds later than the file.
 * Their first frames can carry slightly negative timestamps (B-frame
 * reordering, AAC priming) and Media Source Extensions refuse those; the
 * server adds this and the player takes it off again.
 */
export const STREAM_TIME_SHIFT = 1

// Codecs the server can copy into fragmented MP4 untouched.
const COPYABLE_VIDEO: ReadonlySet<string> = new Set(['h264', 'hevc', 'av1', 'vp9'])

// Every converted stream's audio is stereo AAC.
const STREAM_AUDIO = 'mp4a.40.2'

type StreamMimeTypeProps = { media: MediaItem; mode: StreamMode }

/**
 * The MIME type a converted stream is fed to Media Source Extensions as.
 * A transcode is always 8-bit H.264; a remux keeps the file's video, or is
 * assumed to be H.264 when the file has not been probed yet. An audio
 * file's stream is its audio alone.
 */
export const streamMimeType = ({ media, mode }: StreamMimeTypeProps): string => {
  if (isAudioContainer(media.container)) return `audio/mp4; codecs="${STREAM_AUDIO}"`
  const video =
    mode === PLAYBACK_MODES.transcode || media.videoCodec == null
      ? videoCodecString({ codec: 'h264', bitDepth: 8 })
      : videoCodecString({ codec: media.videoCodec, bitDepth: media.videoBitDepth })
  const codecs = [video, media.audioCodec == null ? null : STREAM_AUDIO].filter(
    (codec): codec is string => codec != null,
  )
  return `video/mp4; codecs="${codecs.join(',')}"`
}

// Best first: cheapest for the server and truest to the file.
const PLAYBACK_ORDER: readonly PlaybackMode[] = [
  PLAYBACK_MODES.direct,
  PLAYBACK_MODES.remux,
  PLAYBACK_MODES.transcode,
]

export type PlaybackPlan = {
  /**
   * The ways to try, best first. The player starts with the first and
   * steps down when one fails. Empty when nothing is expected to work.
   */
  modes: PlaybackMode[]
  // Why the original file cannot play as it is; empty when it can.
  problems: string[]
}

// The server's playback settings a plan follows: whether to force the original file, and what it will convert.
export type PlaybackPolicy = Pick<PlaybackSettings, 'directPlay' | 'transcoding'>

type PlanPlaybackProps = {
  media: MediaItem
  canPlay: CanPlay
  canStream: CanPlay
  // Whether the chosen audio track is the one the file plays by default.
  defaultAudio: boolean
  policy: PlaybackPolicy
}

/**
 * How to play a file here. Direct play when the browser takes the file as
 * it is and the default audio track is wanted; otherwise a remux when the
 * browser can decode the video inside fragmented MP4, and a transcode as
 * the last resort. `canStream` answers for Media Source Extensions
 * (`MediaSource.isTypeSupported`), and says no to everything where they
 * are missing.
 *
 * The policy is the server's, and has no default: a plan made without it
 * would offer what the server refuses, or convert what it is told to send
 * as it is.
 */
export const planPlayback = ({
  media,
  canPlay,
  canStream,
  defaultAudio,
  policy,
}: PlanPlaybackProps): PlaybackPlan => {
  const check = checkDirectPlay({ media, canPlay })
  const direct = check.playable && defaultAudio
  const remux =
    policy.transcoding !== TRANSCODINGS.off &&
    (media.videoCodec == null || COPYABLE_VIDEO.has(media.videoCodec)) &&
    canStream(streamMimeType({ media, mode: PLAYBACK_MODES.remux }))
  // An audio file has no video to transcode, so its remux is its only conversion.
  const transcode =
    !isAudioContainer(media.container) &&
    policy.transcoding === TRANSCODINGS.on &&
    canStream(streamMimeType({ media, mode: PLAYBACK_MODES.transcode }))
  /**
   * Forced, the original file is sent whatever the check says. Only another
   * audio track, which the file cannot switch to, goes through a remux
   * first: the video stays as it is either way.
   */
  if (policy.directPlay === DIRECT_PLAYS.force) {
    return {
      modes:
        !defaultAudio && remux
          ? [PLAYBACK_MODES.remux, PLAYBACK_MODES.direct]
          : [PLAYBACK_MODES.direct],
      problems: check.problems,
    }
  }
  const available: Record<PlaybackMode, boolean> = { direct, remux, transcode }
  const modes = PLAYBACK_ORDER.filter((mode) => available[mode])
  /**
   * Without any way to convert, a file that would play as it is still
   * plays, on its default audio track.
   */
  return {
    modes: modes.length === 0 && check.playable ? [PLAYBACK_MODES.direct] : modes,
    problems: check.problems,
  }
}

type OfferedQualitiesProps = {
  media: MediaItem
  maxHeight: number
}

/**
 * The sizes a viewer can convert a file down to: the ones smaller than the
 * file, in frame and in bitrate where the file's is known, and not over the
 * height the server's settings cap a transcode at. Largest first. A file
 * not probed yet has no size to be under, so it is offered every one. An
 * audio file has no frame, so it is offered none.
 */
export const offeredQualities = ({ media, maxHeight }: OfferedQualitiesProps): StreamQuality[] =>
  isAudioContainer(media.container)
    ? []
    : isStreamQuality.values
        .filter((key) => {
          const size = STREAM_QUALITIES[key]
          return (
            size.height <= maxHeight &&
            size.height <= (media.height ?? Infinity) &&
            size.bitrate < (media.bitrate ?? Infinity)
          )
        })
        .toSorted((a, b) => STREAM_QUALITIES[b].bitrate - STREAM_QUALITIES[a].bitrate)

// The most picture a viewer wants a video played at on a device: the file as it is, or a frame it is held under.
export const VIDEO_QUALITIES = {
  highest: 'highest',
  p2160: '2160p',
  p1440: '1440p',
  p1080: '1080p',
  p720: '720p',
  p480: '480p',
} as const

export const isVideoQuality = oneOf(Object.values(VIDEO_QUALITIES))

export type VideoQuality = (typeof VIDEO_QUALITIES)[keyof typeof VIDEO_QUALITIES]

export const DEFAULT_VIDEO_QUALITY = VIDEO_QUALITIES.highest

// The tallest frame each quality lets through as it is.
const VIDEO_QUALITY_HEIGHTS = {
  [VIDEO_QUALITIES.highest]: Infinity,
  [VIDEO_QUALITIES.p2160]: 2160,
  [VIDEO_QUALITIES.p1440]: 1440,
  [VIDEO_QUALITIES.p1080]: 1080,
  [VIDEO_QUALITIES.p720]: 720,
  [VIDEO_QUALITIES.p480]: 480,
} as const satisfies Record<VideoQuality, number>

// How far over a quality's height a frame may run and still count as that quality: 1920x1088 is a 1080p file.
const FRAME_SLACK = 1.1

// The widescreen frame a width belongs to, so a scope encode's shaved height does not undersell it.
const WIDESCREEN = 9 / 16

type PreferredQualityProps = {
  media: MediaItem
  // The sizes the file can be converted down to, largest first, as `offeredQualities` lists them.
  offered: readonly StreamQuality[]
  preferred: VideoQuality
}

/**
 * The size a file starts converted to under the viewer's preferred quality:
 * the largest one offered that fits it, when the file's frame is over it.
 * Null when the file already fits, has not been probed, or nothing offered
 * fits, and the file then plays as the plan has it.
 */
export const preferredQualityOf = ({
  media,
  offered,
  preferred,
}: PreferredQualityProps): StreamQuality | null => {
  if (media.width == null || media.height == null) return null
  const cap = VIDEO_QUALITY_HEIGHTS[preferred]
  const frame = Math.max(media.height, Math.round(media.width * WIDESCREEN))
  if (frame <= cap * FRAME_SLACK) return null
  return offered.find((quality) => STREAM_QUALITIES[quality].height <= cap) ?? null
}

// What each mode means for the viewer, for the settings menu.
export const describeMode = (mode: PlaybackMode): string => {
  const descriptions: Record<PlaybackMode, string> = {
    direct: 'Playing the original file',
    remux: 'Video untouched, audio converted on the server',
    transcode: 'Video and audio converted on the server',
  }
  return descriptions[mode]
}
