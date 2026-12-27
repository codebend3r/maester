import {
  type CaptionStyle,
  type Chapter,
  FACT_PART_KINDS,
  type FactPart,
  type Marker,
  PLAYBACK_MODES,
  type PictureCue,
  type PlayRepeat,
  type PlaybackMode,
  type VideoFrames,
  formatDuration,
} from '@raven/core'
import type { ComponentProps, ReactNode } from 'react'
import type { AccessibilityActionEvent, AccessibilityActionInfo } from 'react-native'
import type Video from 'react-native-video'

import { PLAYBACK_MODE_NAMES } from '@raven/ui/headless'
import type { IconName } from '@raven/ui/iconDrawings'

import type { PickerProps } from '@/layouts/gridKit'
import type { PlayerHeading } from '@/layouts/playerHeading'
import type { PictureSize } from '@/player/pictureSize'
import type { Picture } from '@/queries/cards'

// How far a skip button moves, in seconds, either way.
export const SKIP_SECONDS = 10

export const SKIP_DIRECTIONS = { back: 'back', forward: 'forward' } as const

export type SkipDirection = (typeof SKIP_DIRECTIONS)[keyof typeof SKIP_DIRECTIONS]

// Each skip's icon: a circle open at the top with an arrowhead, the seconds set inside it.
export const SKIP_ICONS = {
  [SKIP_DIRECTIONS.back]: 'skipBack',
  [SKIP_DIRECTIONS.forward]: 'skipForward',
} as const satisfies Record<SkipDirection, IconName>

// What plays after the video, an episode's next in its show, and how to play it now.
type PlayerNext = { label: string; onPlay: () => void }

// What plays next, with its words for the card that offers it: "Lucky · S01 · E02 · Make 'em Dance".
type PlayerUpNext = PlayerNext & { words: string }

/**
 * A track picker: what it offers, which is picked, and what to do with a pick; the chrome names it.
 * `choice` is the pick in a word or two ("English 5.1"), for a button that says what is set; null
 * until it is known.
 */
export type TrackPicker = Omit<PickerProps<string>, 'label' | 'icon'> & { choice: string | null }

// The transport, once there is a video to drive.
export type Transport = {
  isPaused: boolean
  // Where the video is, in seconds.
  position: number
  // How long it is, in seconds; null until it is known.
  duration: number | null
  onTogglePlay: () => void
  onSeek: (seconds: number) => void
}

// What Repeat last did, counted so the same words twice draw their mark afresh.
export type RepeatSaid = { setting: PlayRepeat; text: string; count: number }

// Whether the video plays again when it ends, as the player's Repeat button shows and steps it.
export type RepeatControl = {
  setting: PlayRepeat
  // How far the video's last seconds have run, 0 to 1, while it is to play again; null otherwise.
  countdown: number | null
  // The last change or restart, for a mark over the picture; null until there is one.
  said: RepeatSaid | null
  // Off, once, always, and off again.
  onStep: () => void
}

/**
 * The video as the screen drives it: its source, what it is told and what it reports. Each
 * chrome draws it under everything, with what only its platform's player takes.
 */
export type VideoSurface = ComponentProps<typeof Video>

/**
 * The small frames of the video playing, which the server makes as it plays: which are ready, and
 * each one's picture.
 */
export type PlayerFrames = { frames: VideoFrames; pictureOf: (index: number) => Picture }

// Whether the chrome has a video to draw yet, or only the line in its place.
export const SURFACE_STATES = { waiting: 'waiting', ready: 'ready' } as const

export type SurfaceState = (typeof SURFACE_STATES)[keyof typeof SURFACE_STATES]

export const surfaceStateOf = (surface: VideoSurface | null): SurfaceState =>
  surface === null ? SURFACE_STATES.waiting : SURFACE_STATES.ready

export type PlayerChromeProps = {
  title: string
  // The title as lines, for a platform that sets it out so: show, season and episode, name, length.
  heading: PlayerHeading
  // What the video is about, for a platform that shows it beside the player; null when unknown.
  summary: string | null
  // The video's poster, for a platform that shows it beside the player; null when it has none.
  artwork: string | null
  // The video, once there is a source to play; null while there is nothing to draw.
  surface: VideoSurface | null
  // The video's size as it is shown, for a platform that lays a vertical one its own way.
  pictureSize: PictureSize
  // A line in place of the video: when it is refused, or when nothing plays.
  notice: string | null
  // Whether the video is still opening, which the chrome shows as raven's mark and a spinner, never in words.
  isOpening: boolean
  // The subtitle cues showing now, as WebVTT text, drawn over the video whether or not the controls are.
  caption: string | null
  // How this device's subtitles look: the size and colour raven draws the cues in, where it draws them.
  captionStyle: CaptionStyle
  // The picture subtitle cues showing now (Blu-ray PGS), laid over the video where the disc puts them.
  pictures: readonly PictureCue[]
  // Null while there is nothing to drive: as the source is asked for, or once nothing plays.
  transport: Transport | null
  audio: TrackPicker | null
  subtitles: TrackPicker | null
  // The original or a size to convert down to, the web's Quality list; null with only one to offer.
  quality: TrackPicker | null
  // Plays the video again when it ends, for a platform that offers it; null while there is nothing to drive.
  repeat: RepeatControl | null
  // The next episode, once the server has named one, or the next video in a shuffle; null for a film or the show's last.
  next: PlayerUpNext | null
  /**
   * The video before this one in a shuffle, which the back-to-the-start button plays in place of
   * starting this one again; null where there is none.
   */
  previous: PlayerNext | null
  // How the video plays, for the corner that says so; null while no way has been picked.
  mode: PlaybackMode | null
  // The playing audio's channels as the corner's chip says them ("5.1", "7.1"); null until known.
  channels: string | null
  // The file's intro, which Skip intro jumps past while the video is inside it; null while none is known.
  intro: Marker | null
  // The file's credits, where the countdown to what plays next starts; null while none are known.
  credits: Marker | null
  // The file's chapters, in order, for a platform that offers them to jump to; empty while none are known.
  chapters: readonly Chapter[]
  // The video's frames for a held key's film strip, for a platform that shows one; null until some are ready.
  film: PlayerFrames | null
  onBack: () => void
}

/**
 * The player's controls, which each platform draws and drives its own way. `shouldDrawCaptions`
 * says whether raven draws the subtitle cues over the video; where it does not, the platform's
 * player draws the track the screen picks, on its own clock.
 */
export type PlayerChromeKit = {
  PlayerChrome: (props: PlayerChromeProps) => ReactNode
  shouldDrawCaptions: boolean
  /**
   * Whether the platform's player draws a file's picture subtitles (Blu-ray PGS) itself while it
   * plays the file as it is: ExoPlayer does, AVPlayer does not. A stream never carries them.
   */
  canDrawPictureSubtitles: boolean
  // Whether a held key runs along a strip of the video's frames, which the server then makes.
  hasFilmStrip: boolean
}

type PLAYER_COPYOfProps = { at: string; length: string }

type PLAYER_COPYChapterProps = { name: string; at: string }

type PLAYER_COPYPlaceProps = { place: number; count: number }

export const PLAYER_COPY = {
  play: 'Play',
  leave: 'Back',
  pause: 'Pause',
  // What the opening mark is called aloud; it is never shown.
  opening: 'Opening the video',
  next: 'Next episode',
  nextVideo: 'Next',
  previousVideo: 'Previous',
  restart: 'Back to the start',
  mute: 'Mute',
  unmute: 'Unmute',
  volume: 'Volume',
  // What holding the speaker does, as the screen reader hints it.
  volumeAction: 'Show the volume slider',
  volumeHint: 'Hold to show the volume slider',
  back: (seconds: number) => `Back ${seconds} seconds`,
  forward: (seconds: number) => `Forward ${seconds} seconds`,
  // The speed of a held finger or a held key on the remote, beside its icon: "2×".
  rate: (rate: number) => `${rate}×`,
  holdForward: (rate: number) => `Playing at ${rate}× speed`,
  runForward: (rate: number) => `Fast forwarding at ${rate}× speed`,
  holdBack: (rate: number) => `Rewinding at ${rate}× speed`,
  seek: 'Position',
  of: ({ at, length }: PLAYER_COPYOfProps) => `${at} of ${length}`,
  audio: 'Audio',
  subtitles: 'Subtitles',
  quality: 'Quality',
  // The Repeat button, said with how it is set: "Repeat: Once".
  repeat: (setting: string) => `Repeat: ${setting}`,
  showControls: 'Show the controls',
  // The picture itself, which a tap plays or pauses while the controls are up.
  pausePicture: 'Pause the video',
  playPicture: 'Play the video',
  skipIntro: 'Skip intro',
  undoSkip: 'Undo skip',
  upNext: 'Up next',
  playNow: 'Play now',
  watchCredits: 'Watch credits',
  // How long until what is next plays by itself: "Plays in 1 second", "Plays in 12 seconds".
  playsIn: (seconds: number) => `Plays in ${seconds} ${seconds === 1 ? 'second' : 'seconds'}`,
  sceneAfter: 'A scene follows the credits',
  chapters: 'Chapters',
  // An untitled chapter by its place: "Chapter 3".
  chapter: (place: number) => `Chapter ${place}`,
  // Which chapter plays, on the button that opens them: "4 of 8".
  chapterPlace: ({ place, count }: PLAYER_COPYPlaceProps) => `${place} of ${count}`,
  // When the video ends if it plays on from here: "Ends 9:13 PM".
  ends: (clock: string) => `Ends ${clock}`,
  // A chapter as read out: "Chapter 3, The Dam, at 12:04".
  chapterLabel: ({ name, at }: PLAYER_COPYChapterProps) => `${name}, at ${at}`,
  separator: ' · ',
} as const

// The actions a screen reader offers on the scrubber: a swipe up or down skips.
const SEEK_ACTIONS = { increment: 'increment', decrement: 'decrement' } as const

const SEEK_ACTION_LIST: AccessibilityActionInfo[] = [
  { name: SEEK_ACTIONS.increment },
  { name: SEEK_ACTIONS.decrement },
]

type ScrubberAccessibilityOfProps = Pick<Transport, 'position' | 'onSeek'> & {
  shown: number
  duration: number
}

/**
 * What a screen reader makes of a scrubber: the time `shown` of the length, and a skip either
 * way from where the video is, so VoiceOver and TalkBack drive it as the remote and the thumb do.
 */
export const scrubberAccessibilityOf = ({
  position,
  shown,
  duration,
  onSeek,
}: ScrubberAccessibilityOfProps) => ({
  accessible: true,
  accessibilityActions: SEEK_ACTION_LIST,
  accessibilityLabel: PLAYER_COPY.seek,
  accessibilityRole: 'adjustable' as const,
  accessibilityValue: {
    min: 0,
    max: Math.round(duration),
    now: Math.round(shown),
    text: PLAYER_COPY.of({ at: formatDuration(shown), length: formatDuration(duration) }),
  },
  onAccessibilityAction: ({ nativeEvent }: AccessibilityActionEvent) => {
    if (nativeEvent.actionName === SEEK_ACTIONS.increment) onSeek(position + SKIP_SECONDS)
    if (nativeEvent.actionName === SEEK_ACTIONS.decrement) onSeek(position - SKIP_SECONDS)
  },
})

type PictureChipsOfProps = Pick<PlayerChromeProps, 'mode' | 'heading' | 'channels'>

/**
 * The corner's chips: the picture's size, then, while it reaches the screen as the file has it,
 * its codec and range, then the playing audio's channels.
 */
const pictureChipsOf = ({ mode, heading, channels }: PictureChipsOfProps): FactPart[] =>
  [
    { kind: FACT_PART_KINDS.resolution, text: heading.quality },
    ...(mode === PLAYBACK_MODES.transcode
      ? []
      : [
          { kind: FACT_PART_KINDS.codec, text: heading.codec },
          { kind: FACT_PART_KINDS.range, text: heading.range },
        ]),
    { kind: FACT_PART_KINDS.text, text: channels },
  ].flatMap(({ kind, text }) => (text === null ? [] : [{ kind, text }]))

type CornerFactsOfProps = PictureChipsOfProps & {
  clock: string
  // When the video ends, "Ends 9:13 PM", for a player that says it; null until its length is known.
  ends?: string | null
}

// What a player's top right corner shows, one under another, and the words it is read out in.
type CornerFacts = { clock: string; chips: FactPart[]; way: string | null; label: string }

// The top right corner both chromes draw: the time of day, the picture's chips, then how the video plays.
export const cornerFactsOf = ({
  mode,
  heading,
  channels,
  clock,
  ends = null,
}: CornerFactsOfProps): CornerFacts => {
  const chips = pictureChipsOf({ mode, heading, channels })
  const way = mode === null ? null : PLAYBACK_MODE_NAMES[mode]
  const label = [clock, ends, ...chips.map(({ text }) => text), way]
    .filter((part): part is string => part !== null)
    .join(', ')
  return { clock, chips, way, label }
}
