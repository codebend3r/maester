import {
  type AudioTrack,
  DOLBY_VISION_PROFILES,
  type DolbyVisionConfig,
  EAC3_MAX_CHANNELS,
  ENCODER_KINDS,
  HLS_COPY_AUDIO_CODECS,
  MAX_HEIGHTS,
  PLAYBACK_MODES,
  QUALITIES,
  STEREO_CHANNELS,
  type StreamMode,
  VIDEO_CODECS,
  eac3Channels,
} from '@raven/core'
import type { VideoEncoder } from '@/ffmpeg/encoder'

export const QUIET = ['-hide_banner', '-loglevel', 'error', '-nostdin']

// ffmpeg's `key=value` progress lines on stdout, read as a run goes.
export const PROGRESS_TO_STDOUT = ['-progress', 'pipe:1', '-nostats'] as const

/**
 * The file's first real video stream. The capital `V` passes over an
 * attached picture, the cover art an MKV, MP4 or audio file can carry, which
 * `v` would take for the video when it comes first.
 */
export const VIDEO_STREAM = '0:V:0'

/**
 * PQ or HLG down to SDR BT.709, so an HDR frame does not come out grey and
 * washed out. Needs ffmpeg built with zimg (`zscale`), which Debian's ffmpeg
 * and jellyfin-ffmpeg both are and Homebrew's is not; the caller checks.
 */
export const TONEMAP_FILTER = [
  'zscale=t=linear:npl=100',
  'format=gbrpf32le',
  'zscale=p=bt709',
  'tonemap=tonemap=hable:desat=0',
  'zscale=t=bt709:m=bt709:r=tv',
  'format=yuv420p',
].join(',')

/**
 * Where to grab a thumbnail from: a tenth of the way in skips studio logos
 * and cold opens without landing in the credits. Very short clips use the
 * first frame.
 */
export const thumbnailSeek = (duration: number | null): number =>
  duration == null || duration < 4 ? 0 : Math.round(duration * 0.1 * 1000) / 1000

type ThumbnailArgsProps = {
  input: string
  output: string
  seek: number
  width: number
  tonemap: boolean
}

/**
 * One JPEG from a video. `-ss` goes before `-i` so ffmpeg jumps straight to
 * the nearest keyframe through the container index instead of decoding
 * everything up to the timestamp: 0.3s against 7.5s for a 1080p HEVC file
 * over SMB. The `thumbnail` filter then picks the most representative of the
 * next 24 frames, which steers clear of fades to black.
 */
export const thumbnailArgs = ({
  input,
  output,
  seek,
  width,
  tonemap,
}: ThumbnailArgsProps): string[] => [
  ...QUIET,
  '-y',
  ...(seek > 0 ? ['-ss', String(seek)] : []),
  '-i',
  input,
  '-map',
  VIDEO_STREAM,
  '-an',
  '-sn',
  '-dn',
  '-frames:v',
  '1',
  '-vf',
  ['thumbnail=n=24', `scale=w=${width}:h=-2`, ...(tonemap ? [TONEMAP_FILTER] : [])].join(','),
  '-q:v',
  '4',
  output,
]

// How wide a film strip's frame is: a TV shows the one in the middle at under a third of its screen.
const FRAME_WIDTH = 480

type FrameArgsProps = { input: string; seconds: number; shouldTonemap: boolean }

/**
 * One small JPEG on stdout from the keyframe at or before `seconds`. Decoding that one alone,
 * rather than on from it to the exact spot, takes a seventh of the CPU, and a frame a few
 * seconds out is as good to find a scene by.
 */
export const frameArgs = ({ input, seconds, shouldTonemap }: FrameArgsProps): string[] => [
  ...QUIET,
  '-skip_frame',
  'nokey',
  '-noaccurate_seek',
  '-ss',
  secondsArg(seconds),
  '-i',
  input,
  '-map',
  VIDEO_STREAM,
  '-an',
  '-sn',
  '-dn',
  '-frames:v',
  '1',
  '-vf',
  [`scale=w=${FRAME_WIDTH}:h=-2`, ...(shouldTonemap ? [TONEMAP_FILTER] : [])].join(','),
  '-q:v',
  '5',
  '-f',
  'image2pipe',
  '-c:v',
  'mjpeg',
  '-',
]

// Seconds as ffmpeg's arguments take them, to the millisecond like the plan.
export const secondsArg = (seconds: number): string => seconds.toFixed(3)

// The scale filter that caps a transcode at `maxHeight` lines without ever upscaling.
const scaleTo = (maxHeight: number): string => `w=-2:h='min(${maxHeight},ih)'`

// How hard a transcode squeezes: one of the playback settings' `QUALITIES`.
export type TranscodeQuality = (typeof QUALITIES)[keyof typeof QUALITIES]

/**
 * How hard each encoder squeezes at each quality: a CRF or QP, and a
 * bitrate in bits per second for VideoToolbox.
 */
type Squeeze = { crf: string; qp: string; bitrate: number }

const QUALITY = {
  [QUALITIES.low]: { crf: '28', qp: '28', bitrate: 4_000_000 },
  [QUALITIES.medium]: { crf: '23', qp: '23', bitrate: 8_000_000 },
  [QUALITIES.high]: { crf: '18', qp: '18', bitrate: 16_000_000 },
} as const satisfies Record<TranscodeQuality, Squeeze>

type TranscodeBitrateProps = {
  quality: TranscodeQuality
  bitrate: number | null
}

/**
 * The video bitrate a transcode aims for: the viewer's ceiling when they
 * asked for a size, else VideoToolbox's target for the quality setting,
 * which the CRF of the other encoders lands near.
 */
export const transcodeBitrate = ({ quality, bitrate }: TranscodeBitrateProps): number =>
  bitrate ?? QUALITY[quality].bitrate

// Codecs every Intel GPU recent enough for VAAPI decodes; anything else decodes on the CPU.
const GPU_DECODES: ReadonlySet<string> = new Set([VIDEO_CODECS.h264, VIDEO_CODECS.hevc])

/**
 * A size the viewer asked for is a ceiling, and an encoder's own target only
 * averages to it: a 2 second buffer lets scenes peak but not past it.
 */
const ceiling = (bitrate: number | null): string[] =>
  bitrate == null ? [] : ['-maxrate', String(bitrate), '-bufsize', String(bitrate * 2)]

// A video's flags before `-i` and after it, and the stream or filter output its `-map` takes.
type VideoArgs = { input: string[]; output: string[]; map: string }

// Where a burned picture subtitle's video comes out of the filter graph.
const BURNED_VIDEO = '[vout]'

// No video at all, for an audio file.
const NO_VIDEO: VideoArgs = { input: [], output: [], map: VIDEO_STREAM }

// What a converted stream does with the picture: nothing (an audio file), copy it, or encode it again.
export const VIDEO_PLAN_KINDS = { none: 'none', copy: 'copy', transcode: 'transcode' } as const

// The MP4 sample entries HEVC is copied under: plain, and Dolby Vision with its configuration box.
const HEVC_TAGS = { plain: 'hvc1', dolbyVision: 'dvh1' } as const

/**
 * ffmpeg's relaxed compliance level. The MP4 muxer in Debian 12's ffmpeg 5.1,
 * which the server image runs (`apps/raven/Dockerfile`), writes a Dolby
 * Vision configuration box (`dvcC`/`dvvC`) only under it; later releases
 * take it too.
 */
export const UNOFFICIAL_COMPLIANCE = 'unofficial'

const STRICT_UNOFFICIAL = ['-strict', UNOFFICIAL_COMPLIANCE]

type CopyVideoProps = {
  videoCodec: string | null
  // The picture's Dolby Vision configuration, or null for a picture without one.
  dolbyVision: DolbyVisionConfig | null
}

type DolbyVisionCopy = CopyVideoProps & { dolbyVision: DolbyVisionConfig }

/**
 * The ways HEVC is copied: plain under `hvc1`, Dolby Vision under `dvh1` with its box, or profile
 * 7's HDR10 base layer alone under `hvc1`, since AVPlayer and a browser decode no profile 7, as
 * Android TV's player plays it.
 */
const HEVC_COPIES = { plain: 'plain', dolbyVision: 'dolbyVision', baseLayer: 'baseLayer' } as const

type HevcCopy = (typeof HEVC_COPIES)[keyof typeof HEVC_COPIES]

const hevcCopyOf = (dolbyVision: DolbyVisionConfig | null): HevcCopy => {
  if (dolbyVision === null) return HEVC_COPIES.plain
  if (dolbyVision.profile === DOLBY_VISION_PROFILES.dualLayer) return HEVC_COPIES.baseLayer
  return HEVC_COPIES.dolbyVision
}

// Whether a copy of the picture is Dolby Vision HEVC, which MP4 carries under `dvh1` with its box.
export const isDolbyVisionCopy = (props: CopyVideoProps): props is DolbyVisionCopy =>
  props.videoCodec === VIDEO_CODECS.hevc &&
  props.dolbyVision !== null &&
  hevcCopyOf(props.dolbyVision) === HEVC_COPIES.dolbyVision

/**
 * The HEVC NAL unit types profile 7 carries its Dolby Vision in, which the HEVC spec leaves
 * unspecified: 62 the RPU, 63 the enhancement layer.
 */
const DOLBY_VISION_NAL_TYPES = [62, 63] as const

/**
 * Takes profile 7's RPU and enhancement layer out of the copy, leaving a plain HDR10 stream.
 * `filter_units` only splits the stream into its NAL units, so it costs next to nothing, and
 * Debian 12's ffmpeg 5.1 has it (its `dovi_rpu` filter came in 6.1).
 */
const BASE_LAYER_FILTER = `filter_units=remove_types=${DOLBY_VISION_NAL_TYPES.join('|')}`

const HEVC_COPY_ARGS = {
  [HEVC_COPIES.plain]: ['-tag:v', HEVC_TAGS.plain],
  [HEVC_COPIES.dolbyVision]: ['-tag:v', HEVC_TAGS.dolbyVision, ...STRICT_UNOFFICIAL],
  [HEVC_COPIES.baseLayer]: ['-tag:v', HEVC_TAGS.plain, '-bsf:v', BASE_LAYER_FILTER],
} as const satisfies Record<HevcCopy, readonly string[]>

const hevcTagArgs = ({ videoCodec, dolbyVision }: CopyVideoProps): readonly string[] =>
  videoCodec === VIDEO_CODECS.hevc ? HEVC_COPY_ARGS[hevcCopyOf(dolbyVision)] : []

/**
 * A remux's video, copied. Safari and AVPlayer only play HEVC in MP4 under
 * the hvc1 tag, and AVPlayer renders Dolby Vision itself (profile 5, which
 * is purple and green as plain HEVC) only under `dvh1` with the `dvcC` box,
 * which ffmpeg writes off the stream's own record under `-strict unofficial`. Profile 7 is
 * copied as its HDR10 base layer under hvc1, since no Apple device or browser decodes it.
 */
export const copyVideo = (props: CopyVideoProps): VideoArgs => ({
  input: [],
  output: ['-c:v', 'copy', ...hevcTagArgs(props)],
  map: VIDEO_STREAM,
})

// A remux's picture, copied as it is.
export type CopyPlan = CopyVideoProps & { kind: typeof VIDEO_PLAN_KINDS.copy }

// A transcode's picture: encoded again to H.264, scaled, squeezed and perhaps tone mapped or burned.
export type TranscodePlan = {
  kind: typeof VIDEO_PLAN_KINDS.transcode
  encoder: VideoEncoder
  videoCodec: string | null
  videoBitDepth: number | null
  tonemap: boolean
  // The frame it is scaled down to, and how hard it is squeezed: the playback settings.
  maxHeight: number
  quality: TranscodeQuality
  // A ceiling on the video bitrate in bits per second, when the viewer asked for a size.
  bitrate: number | null
  // The `0:s:N` picture subtitle burned into the picture, and the canvas it is drawn on.
  burn: BurnSubtitle | null
}

// A picture a converted stream carries: copied or encoded again, as HLS always has one.
export type PicturePlan = CopyPlan | TranscodePlan

// The playback mode each picture plan is: a copy is a remux.
export const PICTURE_MODES = {
  [VIDEO_PLAN_KINDS.copy]: PLAYBACK_MODES.remux,
  [VIDEO_PLAN_KINDS.transcode]: PLAYBACK_MODES.transcode,
} as const satisfies Record<PicturePlan['kind'], StreamMode>

// What a converted stream does with the picture.
type VideoPlan = { kind: typeof VIDEO_PLAN_KINDS.none } | PicturePlan

type VideoArgsOfProps = {
  video: VideoPlan
  // Drops a transcode's frames before this time, on the file's clock, before any other filter.
  trimFrom: number | null
}

// The flags `video` adds to a run.
export const videoArgsOf = ({ video, trimFrom }: VideoArgsOfProps): VideoArgs => {
  switch (video.kind) {
    case VIDEO_PLAN_KINDS.none:
      return NO_VIDEO
    case VIDEO_PLAN_KINDS.copy:
      return copyVideo(video)
    case VIDEO_PLAN_KINDS.transcode:
      return transcodeVideo({ ...video, trimFrom, burn: video.burn?.stream ?? null })
    default: {
      const unknown: never = video
      return unknown
    }
  }
}

// The picture subtitle a plan burns in, or null: only a transcode burns one.
const burnOf = (video: VideoPlan): BurnSubtitle | null =>
  video.kind === VIDEO_PLAN_KINDS.transcode ? video.burn : null

type FiltersOfProps = {
  // Applied to the file's frames before anything is laid over them: the trim.
  before: readonly string[]
  // Applied once the subtitle is laid over: the scale, the tone map, the upload.
  after: readonly string[]
  // The `0:s:N` picture subtitle to burn in, or null for none.
  burn: number | null
}

// A video's filter flags, and the stream or filter output its `-map` takes.
type FilterArgs = { output: string[]; map: string }

/**
 * A video's filters: a plain `-vf` chain, or with a picture subtitle to burn in, a filter graph
 * that lays the subtitle over the frame before it is scaled, so the subtitle scales with it, and
 * whose output `-map` takes. Only a graph can read a second stream.
 */
const filtersOf = ({ before, after, burn }: FiltersOfProps): FilterArgs => {
  if (burn === null) return { output: ['-vf', [...before, ...after].join(',')], map: VIDEO_STREAM }
  const overlay = [`overlay=eof_action=pass`, ...after].join(',')
  const subtitle = `[0:s:${burn}]`
  const graph =
    before.length === 0
      ? `[${VIDEO_STREAM}]${subtitle}${overlay}${BURNED_VIDEO}`
      : `[${VIDEO_STREAM}]${before.join(',')}[base];[base]${subtitle}${overlay}${BURNED_VIDEO}`
  return { output: ['-filter_complex', graph], map: BURNED_VIDEO }
}

type TranscodeVideoProps = Omit<TranscodePlan, 'kind' | 'burn'> & {
  // Drops the frames before this time, on the file's clock, before any other filter.
  trimFrom: number | null
  // The `0:s:N` picture subtitle to burn into the picture, or null for none.
  burn: number | null
}

// An encoder fed from the CPU's filters: its flags before `-i`, and its codec and rate flags.
type FromCpuProps = { input: readonly string[]; encode: readonly string[] }

/**
 * The flags before `-i` and the video encoding after it, for a transcode.
 *
 * - Software: libx264 on the CPU, as fast as quality allows.
 * - VideoToolbox: the Mac's media engine decodes (HEVC included) and encodes.
 * - VAAPI: 8-bit H.264 and HEVC stay on the GPU from decode through scale
 *   to encode. High 10 H.264 decodes on the CPU and uploads for encoding.
 *   HDR stays on the GPU too, its colours converted to BT.709 instead
 *   of tone mapped: a NAS-class CPU tone maps 1080p at about 1.6 fps (seen
 *   on a Celeron J4125), and the GPU's own tone mapper takes HDR10 only. HLG,
 *   what phones record, is made to look right on SDR screens without it.
 *   Anything else decodes on the CPU and is uploaded for the encoder.
 */
const transcodeVideo = ({
  encoder,
  videoCodec,
  videoBitDepth,
  tonemap,
  maxHeight,
  quality,
  bitrate,
  trimFrom,
  burn,
}: TranscodeVideoProps): VideoArgs => {
  const scale = scaleTo(maxHeight)
  const squeeze = QUALITY[quality]
  const trim = trimFrom == null ? [] : [`trim=start=${secondsArg(trimFrom)}`]
  const cpuAfter = [`scale=${scale}`, ...(tonemap ? [TONEMAP_FILTER] : [])]
  // A keyframe every two seconds keeps fragments small, so playback starts and seeks quickly.
  const shared = ['-profile:v', 'high', '-g', '48']
  const cpuFilters = filtersOf({ before: trim, after: cpuAfter, burn })
  // VideoToolbox and libx264 both take 8-bit frames from the CPU's filters.
  const fromCpu = ({ input, encode }: FromCpuProps): VideoArgs => ({
    input: [...input],
    output: [
      ...encode,
      ...ceiling(bitrate),
      ...shared,
      '-pix_fmt',
      'yuv420p',
      ...cpuFilters.output,
    ],
    map: cpuFilters.map,
  })

  switch (encoder.kind) {
    case ENCODER_KINDS.software:
      return fromCpu({
        input: [],
        encode: ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', squeeze.crf],
      })
    case ENCODER_KINDS.videotoolbox:
      return fromCpu({
        input: ['-hwaccel', 'videotoolbox'],
        encode: [
          '-c:v',
          'h264_videotoolbox',
          '-b:v',
          String(transcodeBitrate({ quality, bitrate })),
        ],
      })
    case ENCODER_KINDS.vaapi: {
      const device = ['-init_hw_device', `vaapi=va:${encoder.device}`, '-filter_hw_device', 'va']
      // VAAPI cannot decode High 10 H.264; a subtitle burn also needs frames in CPU memory.
      const isHigh10 = videoCodec === VIDEO_CODECS.h264 && (videoBitDepth ?? 8) > 8
      const gpuDecode =
        burn === null && !isHigh10 && videoCodec != null && GPU_DECODES.has(videoCodec)
      const toBt709 = tonemap
        ? ':out_color_matrix=bt709:out_color_primaries=bt709:out_color_transfer=bt709:out_range=tv'
        : ''
      const filters = filtersOf({
        before: trim,
        after: gpuDecode
          ? [`scale_vaapi=${scale}:format=nv12${toBt709}`]
          : [...cpuAfter, 'format=nv12', 'hwupload'],
        burn,
      })
      return {
        input: [
          ...device,
          ...(gpuDecode
            ? ['-hwaccel', 'vaapi', '-hwaccel_device', 'va', '-hwaccel_output_format', 'vaapi']
            : []),
        ],
        output: [
          '-c:v',
          'h264_vaapi',
          ...(bitrate == null
            ? ['-qp', squeeze.qp]
            : ['-b:v', String(bitrate), ...ceiling(bitrate)]),
          ...shared,
          ...filters.output,
        ],
        map: filters.map,
      }
    }
    default: {
      const unknown: never = encoder
      return unknown
    }
  }
}

/**
 * A short encode from a generated test pattern, to find out whether an
 * encoder really works here: an encoder can be compiled in while the GPU,
 * its driver or the device permissions are missing.
 */
export const encoderTestArgs = (encoder: VideoEncoder): string[] => {
  const { input, output } = transcodeVideo({
    encoder,
    videoCodec: null,
    videoBitDepth: null,
    tonemap: false,
    maxHeight: MAX_HEIGHTS.fullHd,
    quality: QUALITIES.medium,
    bitrate: null,
    trimFrom: null,
    burn: null,
  })
  return [
    ...QUIET,
    ...input,
    '-f',
    'lavfi',
    '-i',
    'testsrc2=size=640x360:rate=24:duration=0.5',
    ...output,
    '-f',
    'null',
    '-',
  ]
}

/**
 * A picture subtitle to burn in: its `0:s:N` stream, and the canvas it is drawn on, the video's
 * own size, which ffmpeg can not find for a track whose first cue lies past its probe.
 */
export type BurnSubtitle = { stream: number; canvas: { width: number; height: number } }

// The flag before `-i` that gives a burn its canvas.
export const canvasArgs = ({ canvas }: BurnSubtitle): string[] => [
  '-canvas_size',
  `${canvas.width}x${canvas.height}`,
]

type StreamArgsProps = {
  input: string
  start: number
  // The `0:a:N` track to play, or null when the file has no audio.
  audio: number | null
  // The picture: none for an audio file, whose stream carries its audio alone.
  video: VideoPlan
  streamShift: number
}

/**
 * A converted stream: fragmented MP4 on stdout, fed to the browser through
 * Media Source Extensions. The stream keeps the file's own clock
 * (`-copyts -start_at_zero`, `frag_discont`, no edit list), shifted by
 * `streamShift` so no timestamp goes negative, which lets the player put
 * every fragment where it belongs whatever point the stream started from.
 *
 * A copy converts only the audio, which costs little more than reading the
 * file. A transcode re-encodes the video to H.264 as well, at most 1080p,
 * tone mapped when the source is HDR and ffmpeg can. An audio file's stream
 * is its audio alone, converted, in fragments cut by time, since every audio
 * frame is a keyframe.
 */
export const streamArgs = ({
  input,
  start,
  audio,
  video,
  streamShift,
}: StreamArgsProps): string[] => {
  const args = videoArgsOf({ video, trimFrom: null })
  const burn = burnOf(video)
  const hasPicture = video.kind !== VIDEO_PLAN_KINDS.none
  /**
   * ffmpeg 5.1 lays a picture subtitle over nothing after a seek on the file's clock, so a burn
   * reads on a clock that starts at the seek and moves its output back onto the file's.
   */
  const clock =
    burn === null
      ? { input: ['-copyts', '-start_at_zero'], shift: streamShift }
      : { input: canvasArgs(burn), shift: streamShift + start }
  return [
    ...QUIET,
    ...args.input,
    ...(start > 0 ? ['-ss', String(start)] : []),
    ...clock.input,
    '-i',
    input,
    ...(hasPicture ? ['-map', args.map] : []),
    ...(audio == null ? [] : ['-map', `0:a:${audio}`]),
    ...args.output,
    ...(audio == null ? [] : ['-c:a', 'aac', '-ac', '2', '-b:a', '192k']),
    '-sn',
    '-dn',
    '-map_metadata',
    '-1',
    '-map_chapters',
    '-1',
    '-max_muxing_queue_size',
    '4096',
    '-output_ts_offset',
    String(clock.shift),
    '-avoid_negative_ts',
    'disabled',
    '-use_editlist',
    '0',
    '-f',
    'mp4',
    '-movflags',
    hasPicture
      ? 'frag_keyframe+empty_moov+default_base_moof+frag_discont'
      : 'empty_moov+default_base_moof+frag_discont',
    /**
     * A remux cannot shorten the source GOP. Flush at least every second
     * even between keyframes so slow reads do not hold several seconds of A/V.
     */
    '-frag_duration',
    '1000000',
    'pipe:1',
  ]
}

type SubtitleWindowArgsProps = {
  input: string
  // The `0:s:N` track.
  stream: number
  start: number
  duration: number
  output: string
}

/**
 * One window of an embedded track as WebVTT. `-ss` before the input seeks
 * through the container index; `-copyts` keeps the cues on the file's
 * clock; and the end is `-to` on the output, an absolute position. A
 * duration before the input does not stop a subtitle-only read: ffmpeg
 * went on to the end of a 74 GB file, 160 seconds for one minute of cues,
 * where `-to` takes under two.
 */
export const subtitleWindowArgs = (props: SubtitleWindowArgsProps): string[] =>
  windowArgs({ ...props, format: ['-f', 'webvtt'] })

/**
 * One window of an embedded picture track (Blu-ray PGS) as the disc's own segments, copied, read
 * as `subtitleWindowArgs` reads text: the server draws the pictures from them itself.
 */
export const pictureWindowArgs = (props: SubtitleWindowArgsProps): string[] =>
  windowArgs({ ...props, format: ['-c:s', 'copy', '-f', 'sup'] })

type WindowArgsProps = SubtitleWindowArgsProps & {
  // How the track is written out: the codec, when it is not the format's own, and the format.
  format: readonly string[]
}

const windowArgs = ({
  input,
  stream,
  start,
  duration,
  output,
  format,
}: WindowArgsProps): string[] => [
  ...QUIET,
  '-y',
  ...(start > 0 ? ['-ss', String(start)] : []),
  '-copyts',
  '-start_at_zero',
  '-i',
  input,
  '-map',
  `0:s:${stream}`,
  '-to',
  String(start + duration),
  ...format,
  output,
]

type SubtitleFileArgsProps = {
  input: string
  output: string
  charset: string | null
}

// A whole sidecar subtitle file as WebVTT, read as `charset` when given.
export const subtitleFileArgs = ({ input, output, charset }: SubtitleFileArgsProps): string[] => [
  ...QUIET,
  '-y',
  ...(charset == null ? [] : ['-sub_charenc', charset]),
  '-i',
  input,
  '-f',
  'webvtt',
  output,
]

type ImageScaleArgsProps = {
  input: string
  output: string
  width: number
}

/**
 * A poster or backdrop beside the media, scaled down to `width` (never up)
 * and saved as a JPEG for the image cache. The original is only read.
 */
export const imageScaleArgs = ({ input, output, width }: ImageScaleArgsProps): string[] => [
  ...QUIET,
  '-y',
  '-i',
  input,
  '-frames:v',
  '1',
  '-vf',
  `scale=w='min(${width},iw)':h=-2`,
  '-q:v',
  '3',
  output,
]

// E-AC-3's bitrate for a channel count: 5.1, the layouts between stereo and it, and stereo or mono.
const eac3Bitrate = (channels: number): string => {
  if (channels >= EAC3_MAX_CHANNELS) return '640k'
  if (channels > STEREO_CHANNELS) return '448k'
  return '224k'
}

// The output streams a run's audio flags name: every audio stream, or the one at `stream` among them.
const audioFlagsFor = (stream: number | undefined) =>
  stream === undefined
    ? { codec: '-c:a', channels: '-ac', bitrate: '-b:a' }
    : { codec: `-c:a:${stream}`, channels: `-ac:a:${stream}`, bitrate: `-b:a:${stream}` }

type Eac3OrCopyArgsProps = {
  track: Pick<AudioTrack, 'codec' | 'channels'>
  // ffprobe's names for the codecs the output carries as they are.
  copies: readonly string[]
  // Which output audio stream the flags name, for a run that carries several; absent for a run with one.
  stream?: number
}

/**
 * How a run carries an audio track: copied when its codec is one of `copies`, else E-AC-3,
 * which keeps surround sound, with the channels it can hold and a bitrate by their count.
 */
export const eac3OrCopyArgs = ({ track, copies, stream }: Eac3OrCopyArgsProps): string[] => {
  const flags = audioFlagsFor(stream)
  if (track.codec !== null && copies.includes(track.codec)) return [flags.codec, 'copy']
  const channels = eac3Channels(track.channels)
  return [
    flags.codec,
    HLS_COPY_AUDIO_CODECS.eac3,
    flags.channels,
    String(channels),
    flags.bitrate,
    eac3Bitrate(channels),
  ]
}

type AudioTranscodeArgsProps = {
  input: string
  output: string
  kbps: number
}

/**
 * A track's first audio stream as AAC at `kbps` in an `.m4a`, its tags kept
 * and its index first so a player starts before the rest arrives. The ipod
 * muxer is mp4's with the M4A brand: it writes the encoder's priming as an
 * edit list, which AVPlayer and ExoPlayer honour, so album seams stay gapless.
 */
export const audioTranscodeArgs = ({ input, output, kbps }: AudioTranscodeArgsProps): string[] => [
  ...QUIET,
  '-y',
  '-i',
  input,
  '-map',
  '0:a:0',
  '-vn',
  '-c:a',
  'aac',
  '-b:a',
  `${kbps}k`,
  '-map_metadata',
  '0',
  '-movflags',
  '+faststart',
  '-f',
  'ipod',
  output,
]
