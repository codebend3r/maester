import { type Infer, oneOf } from '@/schema'

/**
 * What a video, a song or an album does when it ends: it carries on to what is next, plays one
 * more time, or plays again until told otherwise. Apart from the music queue's own
 * `REPEAT_MODES`, which are the whole queue's and whose `one` never ends.
 */
export const PLAY_REPEATS = { off: 'off', once: 'once', always: 'always' } as const

export const isPlayRepeat = oneOf(Object.values(PLAY_REPEATS))

export type PlayRepeat = Infer<typeof isPlayRepeat>

const NEXT_PLAY_REPEATS = {
  [PLAY_REPEATS.off]: PLAY_REPEATS.once,
  [PLAY_REPEATS.once]: PLAY_REPEATS.always,
  [PLAY_REPEATS.always]: PLAY_REPEATS.off,
} as const satisfies Record<PlayRepeat, PlayRepeat>

// The next setting as one button steps them: off, once, always.
export const nextPlayRepeat = (repeat: PlayRepeat): PlayRepeat => NEXT_PLAY_REPEATS[repeat]
