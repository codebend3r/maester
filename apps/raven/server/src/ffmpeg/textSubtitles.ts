import type { SubtitleTrack } from '@raven/core'
import { PROGRESS_TO_STDOUT, QUIET } from '@/ffmpeg/args'
import { DISPOSITIONS } from '@/ffmpeg/probe'
import { ASS_SUBTITLE } from '@/ffmpeg/tracks'

// A text subtitle track a download copy carries.
export type TextSubtitle = {
  track: SubtitleTrack
  // Which of the file's subtitle tracks it is, as ffmpeg's `0:s:N` counts them.
  stream: number
  // The ASS file read in the track's place, its makers' notes taken out; null to read the track itself.
  cleaned: string | null
}

type CleanedSubtitle = TextSubtitle & { cleaned: string }

export const isCleaned = (subtitle: TextSubtitle): subtitle is CleanedSubtitle =>
  subtitle.cleaned !== null

// The text tracks among all of a file's subtitle tracks, each to be read from the file itself.
export const textSubtitlesOf = (subtitles: readonly SubtitleTrack[]): TextSubtitle[] =>
  subtitles.flatMap((track, stream) => (track.supported ? [{ track, stream, cleaned: null }] : []))

// The inputs after the video's own, one for each cleaned track.
export const textSubtitleInputs = (textSubtitles: readonly TextSubtitle[]): string[] =>
  textSubtitles.filter(isCleaned).flatMap(({ cleaned }) => ['-i', cleaned])

// The `-map` of each text subtitle track a download copy carries.
export const textSubtitleMaps = (textSubtitles: readonly TextSubtitle[]): string[] => {
  const cleaned = textSubtitles.filter(isCleaned)
  return textSubtitles.flatMap((subtitle) => [
    '-map',
    isCleaned(subtitle) ? `${cleaned.indexOf(subtitle) + 1}:s:0` : `0:s:${subtitle.stream}`,
  ])
}

// A track's flags as `-disposition` takes them, `0` for none.
const dispositionArg = ({ default: isDefault, forced, hearingImpaired }: SubtitleTrack): string => {
  const flags = [
    isDefault && DISPOSITIONS.default,
    forced && DISPOSITIONS.forced,
    hearingImpaired && DISPOSITIONS.hearingImpaired,
  ].filter((flag) => flag !== false)
  return flags.length > 0 ? flags.join('+') : '0'
}

type TrackTagArgsProps = {
  // The `0:a:N` tracks in the order the copy carries them.
  audio: readonly number[]
  textSubtitles: readonly TextSubtitle[]
}

/**
 * The languages, titles and flags of a copy that reads a cleaned track, which knows none of its
 * own. Naming one stream's metadata stops ffmpeg copying any other's, so every stream is named.
 * Without a cleaned track ffmpeg copies them all by itself.
 */
export const trackTagArgs = ({ audio, textSubtitles }: TrackTagArgsProps): string[] => {
  if (!textSubtitles.some(isCleaned)) return []
  return [
    '-map_metadata:s:v:0',
    '0:s:V:0',
    ...audio.flatMap((index, at) => [`-map_metadata:s:a:${at}`, `0:s:a:${index}`]),
    ...textSubtitles.flatMap(({ track, stream }, at) => [
      `-map_metadata:s:s:${at}`,
      `0:s:s:${stream}`,
      `-disposition:s:${at}`,
      dispositionArg(track),
    ]),
  ]
}

type AssExtractArgsProps = {
  input: string
  subtitles: readonly CleanedSubtitle[]
}

// ASS tracks copied as they are to their `cleaned` paths, all in one read of the file, with progress on stdout.
export const assExtractArgs = ({ input, subtitles }: AssExtractArgsProps): string[] => [
  ...QUIET,
  '-y',
  ...PROGRESS_TO_STDOUT,
  '-i',
  input,
  ...subtitles.flatMap(({ stream, cleaned }) => [
    '-map',
    `0:s:${stream}`,
    '-c',
    'copy',
    '-f',
    ASS_SUBTITLE,
    cleaned,
  ]),
]
