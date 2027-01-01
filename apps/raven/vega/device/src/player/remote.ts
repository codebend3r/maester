import type { SkipStep } from '@raven/core'

// The remote's buttons the player answers, in Vega's `HWEvent` names.
export const REMOTE_EVENTS = {
  select: 'select',
  playPause: 'playpause',
  left: 'left',
  right: 'right',
  skipBackward: 'skip_backward',
  skipForward: 'skip_forward',
} as const

// Which way a button seeks: Left and Right, and the remote's own skip buttons.
const SEEK_DIRECTIONS = new Map<string, SkipStep['direction']>([
  [REMOTE_EVENTS.left, -1],
  [REMOTE_EVENTS.skipBackward, -1],
  [REMOTE_EVENTS.right, 1],
  [REMOTE_EVENTS.skipForward, 1],
])

// The way a button seeks, or null for one that does not.
export const seekDirectionOf = (eventType: string): SkipStep['direction'] | null =>
  SEEK_DIRECTIONS.get(eventType) ?? null

// The buttons that run the playhead while held; the skip buttons only skip, as on the other TVs.
const HOLD_EVENTS = new Set<string>([REMOTE_EVENTS.left, REMOTE_EVENTS.right])

// Whether holding a button runs the playhead.
export const isHoldButton = (eventType: string): boolean => HOLD_EVENTS.has(eventType)

const PLAY_EVENTS = new Set<string>([REMOTE_EVENTS.select, REMOTE_EVENTS.playPause])

// Whether a button plays or pauses the video.
export const isPlayButton = (eventType: string): boolean => PLAY_EVENTS.has(eventType)

// A press of the remote, as Vega tells it.
export type RemoteEvent = { eventType: string; eventKeyAction?: number }

// Vega's `eventKeyAction` for a key going down, which it repeats while held; anything else is its release.
export const KEY_DOWN = 0

// Whether the event is Select coming up, which is when a press of it counts.
export const isSelectRelease = ({ eventType, eventKeyAction }: RemoteEvent): boolean =>
  eventType === REMOTE_EVENTS.select && eventKeyAction !== KEY_DOWN

// How often the player tells the server where playback got to.
export const PROGRESS_EVERY_MS = 10_000

// How often the player looks at where the video stands, for what it draws over it.
export const PLAYHEAD_EVERY_MS = 500
