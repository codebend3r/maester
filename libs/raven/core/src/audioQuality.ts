import type { Track } from '@/contract/music'
import { formatSampleRate } from '@/format'
import { AUDIO_CODECS } from '@/playback'
import { TRACK_STREAM_KINDS, type TrackStream } from '@/trackStream'

const PER_KILO = 1000

// The names the quality line gives the formats it knows by more than their codec's name.
const AUDIO_FORMATS = {
  flac: 'FLAC',
  alac: 'ALAC',
  wav: 'WAV',
  aiff: 'AIFF',
  mp3: 'MP3',
  aac: 'AAC',
  dsd: 'DSD',
} as const

// ffprobe names every PCM and DSD codec by its layout: `pcm_s24le`, `dsd_lsbf`.
const PCM_CODEC_PREFIX = 'pcm_'
const DSD_CODEC_PREFIX = 'dsd_'

// The container that makes a PCM file an AIFF rather than a WAV, as `containerOf` names it.
const AIFF_CONTAINER = 'aiff'

const FORMAT_BY_CODEC: Readonly<Record<string, string>> = {
  [AUDIO_CODECS.flac]: AUDIO_FORMATS.flac,
  [AUDIO_CODECS.alac]: AUDIO_FORMATS.alac,
  [AUDIO_CODECS.mp3]: AUDIO_FORMATS.mp3,
  [AUDIO_CODECS.aac]: AUDIO_FORMATS.aac,
}

/**
 * A file's format as a listener knows it: `WAV` or `AIFF` for PCM in either container, `DSD`
 * for any DSD layout, the known codecs by name, any other codec in capitals, and the container
 * when the server has not read the codec.
 */
const formatOf = ({ codec, container }: Track): string => {
  if (codec === null) return container.toUpperCase()
  if (codec.startsWith(PCM_CODEC_PREFIX)) {
    return container === AIFF_CONTAINER ? AUDIO_FORMATS.aiff : AUDIO_FORMATS.wav
  }
  if (codec.startsWith(DSD_CODEC_PREFIX)) return AUDIO_FORMATS.dsd
  return FORMAT_BY_CODEC[codec] ?? codec.toUpperCase()
}

// The words the quality line says, in every app.
const AUDIO_QUALITY_COPY = {
  downloaded: 'Downloaded',
  // A lossless file's bit depth: "16-bit".
  bitDepth: (bits: number) => `${bits}-bit`,
  // A bitrate: "912 kbps".
  kbps: (kbps: number) => `${kbps} kbps`,
} as const

/**
 * The format and quality of what is playing, each fact in words: the format and a lossless
 * file's bit depth, which a player shows as chips, then the sample rate and the bitrate. A fact
 * the server has not read, or that the stream does not have, is null.
 */
export type AudioQuality = {
  // "FLAC", "MP3", "AAC", "WAV".
  format: string
  // "16-bit", "24-bit"; a lossless file's alone.
  bitDepth: string | null
  // "44.1 kHz"; a lossless file's alone.
  sampleRate: string | null
  // "912 kbps".
  bitrate: string | null
  // Whether it plays from a download, not from the server.
  isDownloaded: boolean
}

const kbpsOf = (kbps: number | null): string | null =>
  kbps === null ? null : AUDIO_QUALITY_COPY.kbps(kbps)

// The file itself: its codec, its resolution when it is lossless, and its bitrate.
export const fileQualityOf = (track: Track): AudioQuality => ({
  format: formatOf(track),
  bitDepth:
    track.isLossless && track.bitDepth !== null
      ? AUDIO_QUALITY_COPY.bitDepth(track.bitDepth)
      : null,
  sampleRate: track.isLossless ? formatSampleRate(track.sampleRate) : null,
  bitrate: kbpsOf(track.bitrate === null ? null : Math.round(track.bitrate / PER_KILO)),
  isDownloaded: false,
})

type AudioQualityOfProps = { track: Track; stream: TrackStream }

type AacQualityOfProps = { kbps: number; isDownloaded: boolean }

// The server's AAC transcode at its bitrate, streamed or saved.
const aacQualityOf = ({ kbps, isDownloaded }: AacQualityOfProps): AudioQuality => ({
  format: AUDIO_FORMATS.aac,
  bitDepth: null,
  sampleRate: null,
  bitrate: kbpsOf(kbps),
  isDownloaded,
})

/**
 * The quality of what is playing, which is not always the track's own file: the file's codec,
 * resolution and bitrate, the transcode's AAC at its bitrate, or the download's: the file's own
 * where it is the file, the AAC's where an earlier version saved a transcode.
 */
export const audioQualityOf = ({ track, stream }: AudioQualityOfProps): AudioQuality => {
  switch (stream.kind) {
    case TRACK_STREAM_KINDS.file:
      return fileQualityOf(track)
    case TRACK_STREAM_KINDS.download:
      return stream.kbps === null
        ? { ...fileQualityOf(track), isDownloaded: true }
        : aacQualityOf({ kbps: stream.kbps, isDownloaded: true })
    case TRACK_STREAM_KINDS.transcode:
      return aacQualityOf({ kbps: stream.kbps, isDownloaded: false })
    default: {
      const unreachable: never = stream
      return unreachable
    }
  }
}

// Which fact a chip says: the format, or a lossless file's bit depth.
export const AUDIO_CHIP_KINDS = { format: 'format', bitDepth: 'bitDepth' } as const

export type AudioChipKind = (typeof AUDIO_CHIP_KINDS)[keyof typeof AUDIO_CHIP_KINDS]

/**
 * The colour a chip wears: one each for the five commonest formats and the five commonest bit
 * depths, and `plain` for anything else, which every app draws as it draws SD's chip.
 */
export const AUDIO_CHIP_TONES = {
  flac: 'flac',
  alac: 'alac',
  wav: 'wav',
  mp3: 'mp3',
  aac: 'aac',
  bits1: 'bits1',
  bits8: 'bits8',
  bits16: 'bits16',
  bits24: 'bits24',
  bits32: 'bits32',
  plain: 'plain',
} as const

export type AudioChipTone = (typeof AUDIO_CHIP_TONES)[keyof typeof AUDIO_CHIP_TONES]

// A tone with a colour of its own: every tone but `plain`.
export type AudioChipHue = Exclude<AudioChipTone, typeof AUDIO_CHIP_TONES.plain>

// One chip of the quality line: what it says, which fact that is, and the colour it wears.
export type AudioChip = { kind: AudioChipKind; text: string; tone: AudioChipTone }

const FORMAT_TONES: Readonly<Record<string, AudioChipTone>> = {
  [AUDIO_FORMATS.flac]: AUDIO_CHIP_TONES.flac,
  [AUDIO_FORMATS.alac]: AUDIO_CHIP_TONES.alac,
  [AUDIO_FORMATS.wav]: AUDIO_CHIP_TONES.wav,
  [AUDIO_FORMATS.mp3]: AUDIO_CHIP_TONES.mp3,
  [AUDIO_FORMATS.aac]: AUDIO_CHIP_TONES.aac,
}

const BIT_DEPTH_TONES: Readonly<Record<string, AudioChipTone>> = {
  [AUDIO_QUALITY_COPY.bitDepth(1)]: AUDIO_CHIP_TONES.bits1,
  [AUDIO_QUALITY_COPY.bitDepth(8)]: AUDIO_CHIP_TONES.bits8,
  [AUDIO_QUALITY_COPY.bitDepth(16)]: AUDIO_CHIP_TONES.bits16,
  [AUDIO_QUALITY_COPY.bitDepth(24)]: AUDIO_CHIP_TONES.bits24,
  [AUDIO_QUALITY_COPY.bitDepth(32)]: AUDIO_CHIP_TONES.bits32,
}

// The facts a player shows as chips, each in its colour: the format, then the bit depth when there is one.
export const qualityChipsOf = ({ format, bitDepth }: AudioQuality): AudioChip[] => [
  {
    kind: AUDIO_CHIP_KINDS.format,
    text: format,
    tone: FORMAT_TONES[format] ?? AUDIO_CHIP_TONES.plain,
  },
  ...(bitDepth === null
    ? []
    : [
        {
          kind: AUDIO_CHIP_KINDS.bitDepth,
          text: bitDepth,
          tone: BIT_DEPTH_TONES[bitDepth] ?? AUDIO_CHIP_TONES.plain,
        },
      ]),
]

// The chips' words alone, for a line that says the quality without drawing it.
export const qualityChipWordsOf = (quality: AudioQuality): string[] =>
  qualityChipsOf(quality).map((chip) => chip.text)

// What follows the chips, in order: the sample rate, the bitrate, and "Downloaded" for a download.
export const qualityRestOf = ({ sampleRate, bitrate, isDownloaded }: AudioQuality): string[] =>
  [sampleRate, bitrate, isDownloaded ? AUDIO_QUALITY_COPY.downloaded : null].flatMap((fact) =>
    fact === null ? [] : [fact],
  )
