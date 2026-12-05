import type { VideoPlayer } from '@amazon-devices/react-native-w3cmedia'

// The remote's buttons the player answers, in Vega's `HWEvent` names.
export const REMOTE_EVENTS = {
  select: 'select',
  playPause: 'playpause',
  left: 'left',
  right: 'right',
  skipBackward: 'skip_backward',
  skipForward: 'skip_forward',
} as const

type RemoteEvent = (typeof REMOTE_EVENTS)[keyof typeof REMOTE_EVENTS]

// How far Left and Right, and the remote's skip buttons, move the video.
const SEEK_STEP_S = 10

// How often the player tells the server where playback got to.
export const PROGRESS_EVERY_MS = 10_000

type RemoteAnswer = (video: VideoPlayer) => void

const togglePlay: RemoteAnswer = (video) =>
  void (video.paused ? video.play() : Promise.resolve(video.pause())).catch(() => undefined)

const seekBy =
  (seconds: number): RemoteAnswer =>
  (video) => {
    video.currentTime = Math.max(0, video.currentTime + seconds)
  }

const ignore: RemoteAnswer = () => undefined

const REMOTE_ANSWERS = new Map<string, RemoteAnswer>(
  Object.entries({
    [REMOTE_EVENTS.select]: togglePlay,
    [REMOTE_EVENTS.playPause]: togglePlay,
    [REMOTE_EVENTS.left]: seekBy(-SEEK_STEP_S),
    [REMOTE_EVENTS.skipBackward]: seekBy(-SEEK_STEP_S),
    [REMOTE_EVENTS.right]: seekBy(SEEK_STEP_S),
    [REMOTE_EVENTS.skipForward]: seekBy(SEEK_STEP_S),
  } as const satisfies Record<RemoteEvent, RemoteAnswer>),
)

// What a press of the remote does to the video; a button the player has no use for does nothing.
export const remoteAnswerOf = (eventType: string): RemoteAnswer =>
  REMOTE_ANSWERS.get(eventType) ?? ignore
