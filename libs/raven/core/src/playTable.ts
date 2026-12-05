import type { MediaItem } from '@/contract'
import {
  audioCodecString,
  type CanPlay,
  containerMimeType,
  type PlaybackPlan,
  type PlaybackPolicy,
  planPlayback,
  videoCodecString,
} from '@/playback'
import { isString } from '@/schema'

/**
 * What a native player takes as it is, in the names a `MediaItem` carries (ffprobe's), for a
 * client with no `canPlayType` to ask. Each video codec lists the bit depths it decodes, as
 * `videoCodecString` tells them apart: it writes one string for 8 bits and one for anything
 * deeper, so 10 stands for 12 too.
 */
export type PlayTable = {
  containers: readonly string[]
  videoCodecs: Readonly<Record<string, readonly number[]>>
  audioCodecs: readonly string[]
  /**
   * The codecs listed above that some files or devices still refuse, in every container the
   * table plays. A maybe counts as a yes for a viewer who prefers direct play, as a browser's
   * "maybe" does, and as a no otherwise.
   */
  maybes: readonly string[]
}

const CODECS_PARAM = /codecs="([^"]*)"/

type MimeParts = { type: string; codecs: string[] }

// A MIME type as core writes it: `video/mp4`, or `video/mp4; codecs="avc1.640028,mp4a.40.2"`.
const mimePartsOf = (mimeType: string): MimeParts => {
  const [type = '', ...params] = mimeType.split(';')
  const listed = CODECS_PARAM.exec(params.join(';'))?.[1] ?? ''
  return {
    type: type.trim(),
    codecs: listed
      .split(',')
      .map((codec) => codec.trim())
      .filter((codec) => codec !== ''),
  }
}

// Yes when the container and every codec named are in the table, in core's strings.
const canPlayFrom = (table: PlayTable): CanPlay => {
  const types = new Set(
    table.containers.map((container) => containerMimeType(container)).filter(isString),
  )
  const codecs = new Set(
    [
      ...Object.entries(table.videoCodecs).flatMap(([codec, bitDepths]) =>
        bitDepths.map((bitDepth) => videoCodecString({ codec, bitDepth })),
      ),
      ...table.audioCodecs.map((codec) => audioCodecString(codec)),
    ].filter(isString),
  )
  return (mimeType) => {
    const asked = mimePartsOf(mimeType)
    return types.has(asked.type) && asked.codecs.every((codec) => codecs.has(codec))
  }
}

// What the player plays for sure: the table without its maybes.
const surelyOf = (table: PlayTable): PlayTable => {
  const isSure = (codec: string) => !table.maybes.includes(codec)
  return {
    ...table,
    videoCodecs: Object.fromEntries(
      Object.entries(table.videoCodecs).filter(([codec]) => isSure(codec)),
    ),
    audioCodecs: table.audioCodecs.filter(isSure),
    maybes: [],
  }
}

export type PlaySupport = Pick<Parameters<typeof planPlayback>[0], 'canPlay' | 'canStream'> & {
  // `canPlay` with every maybe a no, for a viewer who would rather the server convert one.
  canPlaySurely: CanPlay
}

/**
 * What `planPlayback` asks a player the table describes. A native app converts through the
 * server's HLS route, never Media Source Extensions: fragmented MP4 (`streamMimeType`'s
 * `video/mp4`) with the video copied or made H.264, and the audio copied or made E-AC-3. A
 * stream plays, then, where its video plays in MP4, which is what `canPlay` answers for that
 * string, so `canStream` is `canPlay`. A maybe never refuses a stream: a remux re-tags HEVC
 * `hvc1`, and its audio is copied or made E-AC-3.
 */
export const playSupportOf = (table: PlayTable): PlaySupport => {
  const canPlay = canPlayFrom(table)
  return { canPlay, canStream: canPlay, canPlaySurely: canPlayFrom(surelyOf(table)) }
}

type PlanOnSupportProps = {
  media: MediaItem
  support: PlaySupport
  policy: PlaybackPolicy
  // Whether a maybe is tried as it is from the start, for a viewer who prefers direct play.
  shouldTryMaybes: boolean
}

/**
 * The ways a native player plays a video, under the server's policy: what it plays for sure
 * first, and the generous answer, maybes as yeses, when the viewer prefers direct play or when
 * nothing sure is left. The original file is planned with its default audio, since direct play
 * switches audio tracks itself.
 */
export const planOnSupport = ({
  media,
  support,
  policy,
  shouldTryMaybes,
}: PlanOnSupportProps): PlaybackPlan => {
  const planWith = (canPlay: CanPlay): PlaybackPlan =>
    planPlayback({ media, canPlay, canStream: support.canStream, defaultAudio: true, policy })
  const generous = planWith(support.canPlay)
  const sure = shouldTryMaybes ? generous : planWith(support.canPlaySurely)
  return sure.modes.length > 0 ? sure : generous
}
