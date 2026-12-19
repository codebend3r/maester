import {
  HLS_SEGMENT_SECONDS,
  PLAYBACK_MODES,
  type PlaybackMode,
  type SubtitleTrack,
  VIDEO_RANGES,
  type VideoRange,
  subtitleLabel,
} from '@raven/core'
import { type SegmentPlan, segmentDurations } from '@/hls/segmentPlan'

type SubtitleRendition = { track: SubtitleTrack; uri: string }

const SUBTITLE_GROUP = 'subs'

// RFC 8216's enumerated values for an attribute that is on or off.
const HLS_SWITCH = { yes: 'YES', no: 'NO' } as const

const yesNo = (isYes: boolean) => (isYes ? HLS_SWITCH.yes : HLS_SWITCH.no)

// A quoted attribute value has no escape in RFC 8216, so a quote or a line break cannot appear in one.
const quoted = (value: string): string => `"${value.replace(/["\r\n]/g, '')}"`

const extinf = (seconds: number): string => `#EXTINF:${seconds.toFixed(3)},`

type CountedNameProps = {
  label: string
  taken: ReadonlySet<string>
  count: number
  // Which free count to give, 1 for the first free one from `count` on.
  nth: number
}

// The label with the `nth` count from `count` on that names nothing in `taken`.
const countedName = ({ label, taken, count, nth }: CountedNameProps): string => {
  const name = `${label} ${count}`
  if (taken.has(name)) return countedName({ label, taken, count: count + 1, nth })
  return nth === 1 ? name : countedName({ label, taken, count: count + 1, nth: nth - 1 })
}

/**
 * `NAME` must be unique within a group: a repeat of a label gets the first
 * count after it that is neither a name given yet nor another track's label.
 */
const uniqueNames = (labels: readonly string[]): string[] => {
  const taken = new Set(labels)
  return labels.map((label, index) => {
    const repeats = labels.slice(0, index).filter((earlier) => earlier === label).length
    return repeats === 0 ? label : countedName({ label, taken, count: 2, nth: repeats })
  })
}

const renditionName = (track: SubtitleTrack): string => {
  const { name, details } = subtitleLabel({ track })
  return details ? `${name} (${details})` : name
}

const mediaLine = ({ track, uri, name }: SubtitleRendition & { name: string }): string =>
  [
    '#EXT-X-MEDIA:TYPE=SUBTITLES',
    `GROUP-ID=${quoted(SUBTITLE_GROUP)}`,
    `NAME=${quoted(name)}`,
    ...(track.language == null ? [] : [`LANGUAGE=${quoted(track.language)}`]),
    `DEFAULT=${HLS_SWITCH.no}`,
    `AUTOSELECT=${yesNo(track.forced)}`,
    `FORCED=${yesNo(track.forced)}`,
    `URI=${quoted(uri)}`,
  ].join(',')

// RFC 8216's `VIDEO-RANGE` for each range: Dolby Vision and HDR10 are both PQ transfers.
const HLS_VIDEO_RANGES = {
  [VIDEO_RANGES.sdr]: 'SDR',
  [VIDEO_RANGES.hdr10]: 'PQ',
  [VIDEO_RANGES.hlg]: 'HLG',
  [VIDEO_RANGES.dolbyVision]: 'PQ',
} as const satisfies Record<VideoRange, string>

type HlsVideoRangeProps = { mode: PlaybackMode; videoRange: VideoRange }

// A transcode is 8-bit H.264 SDR whatever the file is; a remux keeps the file's range.
const hlsVideoRange = ({ mode, videoRange }: HlsVideoRangeProps): string =>
  mode === PLAYBACK_MODES.transcode
    ? HLS_VIDEO_RANGES[VIDEO_RANGES.sdr]
    : HLS_VIDEO_RANGES[videoRange]

type MasterPlaylistProps = {
  mode: PlaybackMode
  // The file's picture range, which the variant declares as `VIDEO-RANGE` when remuxed.
  videoRange: VideoRange
  variantUri: string
  subtitles: readonly SubtitleRendition[]
  codecs: string
  resolution: { width: number; height: number }
  bandwidth: number
}

/**
 * The master playlist: one variant, and a rendition for each text subtitle
 * track (a picture track has none). The caller builds every URI so each
 * carries the request's ticket. Open-GOP remux segments begin with leading
 * pictures that need the previous segment, so only a transcode, which cuts
 * at closed keyframes, may claim independent segments.
 */
export const masterPlaylist = ({
  mode,
  videoRange,
  variantUri,
  subtitles,
  codecs,
  resolution,
  bandwidth,
}: MasterPlaylistProps): string => {
  const renditions = subtitles.filter(({ track }) => track.supported)
  const names = uniqueNames(renditions.map(({ track }) => renditionName(track)))
  const streamInf = [
    `#EXT-X-STREAM-INF:BANDWIDTH=${bandwidth}`,
    `CODECS=${quoted(codecs)}`,
    `RESOLUTION=${resolution.width}x${resolution.height}`,
    `VIDEO-RANGE=${hlsVideoRange({ mode, videoRange })}`,
    ...(renditions.length === 0 ? [] : [`SUBTITLES=${quoted(SUBTITLE_GROUP)}`]),
  ].join(',')

  return [
    '#EXTM3U',
    '#EXT-X-VERSION:7',
    ...(mode === PLAYBACK_MODES.transcode ? ['#EXT-X-INDEPENDENT-SEGMENTS'] : []),
    ...renditions.map((rendition, index) => mediaLine({ ...rendition, name: names[index] ?? '' })),
    streamInf,
    variantUri,
    '',
  ].join('\n')
}

type MediaPlaylistProps = {
  plan: SegmentPlan
  initUri: string
  segmentUri: (n: number) => string
  // Where the player opens, in seconds into the playlist; 0 names no start, the player's own.
  startOffset?: number
}

// The video playlist: every segment of the plan, behind the init segment.
export const mediaPlaylist = ({
  plan,
  initUri,
  segmentUri,
  startOffset = 0,
}: MediaPlaylistProps): string => {
  const durations = segmentDurations(plan)
  return [
    '#EXTM3U',
    '#EXT-X-VERSION:7',
    '#EXT-X-PLAYLIST-TYPE:VOD',
    /**
     * A resume opens at its spot: AVPlayer and ExoPlayer load from the segment
     * holding it, never from segment 0 and then seek, so the session's first
     * conversion is the one the viewer waits on.
     */
    ...(startOffset > 0 ? [`#EXT-X-START:TIME-OFFSET=${startOffset.toFixed(3)},PRECISE=YES`] : []),
    `#EXT-X-TARGETDURATION:${Math.ceil(durations.reduce((longest, seconds) => Math.max(longest, seconds), 0))}`,
    `#EXT-X-MAP:URI=${quoted(initUri)}`,
    ...durations.flatMap((seconds, n) => [extinf(seconds), segmentUri(n)]),
    '#EXT-X-ENDLIST',
    '',
  ].join('\n')
}

const SUBTITLE_SEGMENT_MS = HLS_SEGMENT_SECONDS * 1000

// How many six-second WebVTT segments a subtitle playlist of `duration` seconds lists.
export const subtitleSegmentCount = (duration: number): number =>
  Math.ceil(Math.round(duration * 1000) / SUBTITLE_SEGMENT_MS)

type SubtitlePlaylistProps = {
  duration: number
  segmentUri: (n: number) => string
}

// A subtitle track's playlist: six-second WebVTT segments, the last one shorter.
export const subtitlePlaylist = ({ duration, segmentUri }: SubtitlePlaylistProps): string => {
  const durationMs = Math.round(duration * 1000)
  return [
    '#EXTM3U',
    '#EXT-X-VERSION:3',
    '#EXT-X-PLAYLIST-TYPE:VOD',
    `#EXT-X-TARGETDURATION:${HLS_SEGMENT_SECONDS}`,
    ...Array.from({ length: subtitleSegmentCount(duration) }, (_, n) => [
      extinf(Math.min(SUBTITLE_SEGMENT_MS, durationMs - n * SUBTITLE_SEGMENT_MS) / 1000),
      segmentUri(n),
    ]).flat(),
    '#EXT-X-ENDLIST',
    '',
  ].join('\n')
}
