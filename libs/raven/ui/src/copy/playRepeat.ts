import { PLAY_REPEATS, type PlayRepeat } from '@raven/core'
import type { IconName } from '@/components/Icon/drawings'

// What each repeat setting wears, wherever a video, a song or an album shows its own.
export const PLAY_REPEAT_ICONS = {
  [PLAY_REPEATS.off]: 'repeat',
  [PLAY_REPEATS.once]: 'repeatOne',
  [PLAY_REPEATS.always]: 'repeat',
} as const satisfies Record<PlayRepeat, IconName>

// What each repeat setting is called.
export const PLAY_REPEAT_NAMES = {
  [PLAY_REPEATS.off]: 'Off',
  [PLAY_REPEATS.once]: 'Once',
  [PLAY_REPEATS.always]: 'Always',
} as const satisfies Record<PlayRepeat, string>

// What a video player says as Repeat is set, and as the video starts again.
export const PLAY_REPEAT_COPY = {
  set: {
    [PLAY_REPEATS.off]: 'Repeat off',
    [PLAY_REPEATS.once]: 'Repeat once',
    [PLAY_REPEATS.always]: 'Repeat always',
  } satisfies Record<PlayRepeat, string>,
  playingAgain: 'Playing again',
} as const
