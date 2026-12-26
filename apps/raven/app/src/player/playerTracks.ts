import {
  type MediaTracks,
  PICTURE_SUBTITLES,
  PLAYBACK_MODES,
  type PictureSubtitles,
  SUBTITLE_SOURCES,
  type PlaybackMode,
  type SubtitleTrack,
  type TrackLabel,
  audioLabel,
  formatChannels,
  hlsAudioChannels,
  isOverlaySubtitle,
  isShowableSubtitle,
  languageName,
} from '@raven/core'

import { PLAYER_TRACKS_COPY } from '@/player/copy'

// The subtitle picker's own choices beside the tracks: off, which no track id takes.
export const SUBTITLE_CHOICES = { off: 'off' } as const

// A choice in a track picker: its key and how it reads.
type TrackOption = { key: string; label: string }

const labelText = ({ name, details }: TrackLabel): string =>
  details === '' ? name : `${name} · ${details}`

type PlayingChannelsOfProps = {
  mode: PlaybackMode | null
  tracks: MediaTracks | null
  // The playing track's index.
  audio: number | null
}

/**
 * The channels the playing audio reaches the player with, as the corner's chip says them ("5.1",
 * "7.1"): the file's own track as it is, and over HLS as the server carries it (copied, or
 * E-AC-3 up to 5.1). Null until the track and the way it plays are known.
 */
export const playingChannelsOf = ({
  mode,
  tracks,
  audio,
}: PlayingChannelsOfProps): string | null => {
  const track = tracks?.audio.find((candidate) => candidate.index === audio) ?? null
  if (track === null || mode === null) return null
  return formatChannels(mode === PLAYBACK_MODES.direct ? track.channels : hlsAudioChannels(track))
}

// The file's audio tracks, keyed by their index.
export const audioOptionsOf = (tracks: MediaTracks): TrackOption[] =>
  tracks.audio.map((track) => ({ key: String(track.index), label: labelText(audioLabel(track)) }))

type AudioChoiceOfProps = Pick<PlayingChannelsOfProps, 'tracks' | 'audio'>

/**
 * The playing audio track in a word or two, for the picker's button: "English 5.1". Its title and
 * codec stay in the list; null until a track is known to play.
 */
export const audioChoiceOf = ({ tracks, audio }: AudioChoiceOfProps): string | null => {
  const track = tracks?.audio.find((candidate) => candidate.index === audio) ?? null
  if (track === null) return null
  return [audioLabel(track).name, formatChannels(track.channels)]
    .filter((part) => part !== null)
    .join(' ')
}

/**
 * How a subtitle track reads on a TV: its language, and SDH when it is for the deaf and hard of
 * hearing. The title, forced flag, sidecar and how a picture track is shown stay out.
 */
const subtitleLabelOf = (track: SubtitleTrack): string => {
  const name = languageName({ tag: track.language }) ?? PLAYER_TRACKS_COPY.unknownLanguage
  return track.hearingImpaired ? `${name} · ${PLAYER_TRACKS_COPY.hearingImpaired}` : name
}

// The subtitle tracks every player can show: text ones, which become WebVTT.
const showable = (tracks: MediaTracks): SubtitleTrack[] =>
  tracks.subtitles.filter((track) => track.supported)

// The ways a picture track can be shown on this device now.
export type PictureWays = {
  // Whether the player draws the file's picture tracks now: it can, and it plays the file as it is.
  canDraw: boolean
  // Whether raven lays the server's timed pictures over the video itself, as it draws text.
  canOverlay: boolean
  // Whether the plan holds a transcode, which burns a picture track into the picture.
  canBurn: boolean
}

type PicturesForProps = PictureWays & { track: SubtitleTrack }

/**
 * How the player shows a picture track now: drawing it (the player from its file, or raven over
 * the video when the server reads the track into pictures) beats burning it, which beats neither.
 */
export const picturesFor = ({
  track,
  canDraw,
  canOverlay,
  canBurn,
}: PicturesForProps): PictureSubtitles => {
  if (canDraw || (canOverlay && isOverlaySubtitle(track))) return PICTURE_SUBTITLES.drawn
  return canBurn ? PICTURE_SUBTITLES.burned : PICTURE_SUBTITLES.hidden
}

type SubtitleOptionsOfProps = {
  tracks: MediaTracks
  // The ways a picture track can be shown now.
  ways: PictureWays
}

/**
 * Subtitles off, then each track the player can show now, keyed by its id: the text tracks,
 * and each picture track there is a way to show, each by its language and SDH alone.
 */
export const subtitleOptionsOf = ({ tracks, ways }: SubtitleOptionsOfProps): TrackOption[] => [
  { key: SUBTITLE_CHOICES.off, label: PLAYER_TRACKS_COPY.off },
  ...tracks.subtitles
    .filter((track) => isShowableSubtitle({ track, pictures: picturesFor({ track, ...ways }) }))
    .map((track) => ({ key: track.id, label: subtitleLabelOf(track) })),
]

type FilePlaceForProps = { tracks: MediaTracks; subtitle: string }

/**
 * Where a subtitle track sits among the file's own subtitle tracks, text and picture alike, as
 * ExoPlayer lists them when it plays the file; null for a sidecar, which the file does not hold.
 */
export const filePlaceFor = ({ tracks, subtitle }: FilePlaceForProps): number | null => {
  const place = tracks.subtitles
    .filter((track) => track.source === SUBTITLE_SOURCES.embedded)
    .findIndex((track) => track.id === subtitle)
  return place < 0 ? null : place
}

type AudioPlaceForProps = {
  mode: PlaybackMode
  tracks: MediaTracks
  audio: number | null
}

/**
 * Which of the player's audio tracks to play, by its place among them, or null to leave the
 * choice to the player. Direct play switches among the file's own tracks, which AVPlayer keeps
 * in the file's order. A stream carries only the one track the session asked the server for.
 */
export const audioPlaceFor = ({ mode, tracks, audio }: AudioPlaceForProps): number | null => {
  if (mode !== PLAYBACK_MODES.direct || audio === null) return null
  const place = tracks.audio.findIndex((track) => track.index === audio)
  return place < 0 ? null : place
}

type SubtitlePlaceForProps = {
  mode: PlaybackMode
  tracks: MediaTracks
  subtitle: string | null
}

/**
 * Which of a stream's subtitle renditions to show, by its place among them, or null to leave the
 * choice to the player. The server's master playlist lists a rendition for each text track, in
 * the file's order, and only a stream (remux or transcode) has them.
 */
export const subtitlePlaceFor = ({
  mode,
  tracks,
  subtitle,
}: SubtitlePlaceForProps): number | null => {
  if (mode === PLAYBACK_MODES.direct || subtitle === null) return null
  const place = showable(tracks).findIndex((track) => track.id === subtitle)
  return place < 0 ? null : place
}
