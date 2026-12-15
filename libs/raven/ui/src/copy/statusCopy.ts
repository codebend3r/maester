import { WATCHED_STATES, type WatchedState } from '@raven/core'

/**
 * How much of a title is watched, beside the check of its Watched mark on every Raven: of a
 * show's or a season's episodes, or a single film or episode, which is watched or is not.
 */
export const WATCHED_VALUES = {
  group: {
    [WATCHED_STATES.unwatched]: 'None',
    [WATCHED_STATES.partly]: 'Some',
    [WATCHED_STATES.watched]: 'All',
  },
  single: {
    [WATCHED_STATES.unwatched]: 'No',
    [WATCHED_STATES.partly]: 'No',
    [WATCHED_STATES.watched]: 'Yes',
  },
} as const satisfies Record<string, Record<WatchedState, string>>

// How a mark in a status panel is inked: on in the bright accent, part way in the main ink, off in the quiet one.
export const MARK_TONES = { on: 'on', partial: 'partial', off: 'off' } as const

export type MarkTone = (typeof MARK_TONES)[keyof typeof MARK_TONES]

// The tone of a Watched mark in each state.
export const WATCHED_TONES = {
  [WATCHED_STATES.unwatched]: MARK_TONES.off,
  [WATCHED_STATES.partly]: MARK_TONES.partial,
  [WATCHED_STATES.watched]: MARK_TONES.on,
} as const satisfies Record<WatchedState, MarkTone>
