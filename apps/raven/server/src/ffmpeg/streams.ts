import {
  type AudioStream,
  type MediaStreams,
  VIDEO_RANGES,
  type VideoRange,
  type VideoStream,
} from '@raven/core'
import {
  CODEC_TYPES,
  COLOR_TRANSFERS,
  DISPOSITIONS,
  disposition,
  dolbyVisionOf,
  hasDolbyVision,
  isDolbyVisionOnly,
  numeric,
} from '@/ffmpeg/probe'
import { recordOf, recordsOf, textOf } from '@/externalJson'

type Stream = Record<string, unknown>

// What ffprobe says for a codec with no profile names, lower-cased.
const PROFILES = { unknown: 'unknown' } as const

// mkvmerge's tag for a stream's bitrate, `BPS-eng` and the like in older versions.
const TAGS = { bps: 'BPS' } as const

// ffprobe says 'unknown' for a codec it has no profile names for.
const profileOf = (stream: Stream): string | null => {
  const profile = textOf(stream.profile)
  return profile == null || profile.toLowerCase() === PROFILES.unknown ? null : profile
}

/**
 * MP4 keeps each stream's bitrate in the stream; Matroska has none of its
 * own, and mkvmerge writes it as a `BPS` tag (`BPS-eng` in older versions).
 */
const bitrateOf = (stream: Stream): number | null => {
  const tags = recordOf(stream.tags)
  const tagged = Object.entries(tags).find(
    ([name]) => name === TAGS.bps || name.startsWith(`${TAGS.bps}-`),
  )
  return numeric(stream.bit_rate) ?? numeric(tagged?.[1])
}

// Dolby Vision wins over the HDR10 or HLG base layer it may sit on.
const rangeOf = (stream: Stream): VideoRange => {
  if (hasDolbyVision(stream)) return VIDEO_RANGES.dolbyVision
  if (stream.color_transfer === COLOR_TRANSFERS.pq) return VIDEO_RANGES.hdr10
  if (stream.color_transfer === COLOR_TRANSFERS.hlg) return VIDEO_RANGES.hlg
  return VIDEO_RANGES.sdr
}

const isCoverArt = (stream: Stream): boolean =>
  disposition({ stream, flag: DISPOSITIONS.attachedPicture })

/**
 * Reads the picture and every audio track in detail from `ffprobe
 * -show_streams -of json` output. The video is the first stream that is not
 * cover art, as the index's is; the audio tracks are numbered as
 * `parseTracks` numbers them.
 */
export const parseStreams = (output: unknown): MediaStreams => {
  const streams = recordsOf(recordOf(output).streams)
  const picture = streams.find(
    (stream) => stream.codec_type === CODEC_TYPES.video && !isCoverArt(stream),
  )
  const video: VideoStream | null = picture
    ? {
        codec: textOf(picture.codec_name),
        profile: profileOf(picture),
        bitrate: bitrateOf(picture),
        range: rangeOf(picture),
        isDolbyVisionOnly: isDolbyVisionOnly(picture),
        dolbyVision: dolbyVisionOf(picture),
      }
    : null
  const audio = streams
    .filter((stream) => stream.codec_type === CODEC_TYPES.audio)
    .map((stream, index): AudioStream => ({
      index,
      codec: textOf(stream.codec_name),
      profile: profileOf(stream),
      channels: numeric(stream.channels),
      bitrate: bitrateOf(stream),
      sampleRate: numeric(stream.sample_rate),
    }))
  return { video, audio }
}
