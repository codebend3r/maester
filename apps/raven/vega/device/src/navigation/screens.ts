import type { MediaItem } from '@raven/core'

export const SCREEN_KINDS = {
  home: 'home',
  item: 'item',
  player: 'player',
} as const

// What each screen is opened with.
type ScreenParams = {
  [SCREEN_KINDS.home]: Record<never, never>
  [SCREEN_KINDS.item]: { itemId: number }
  [SCREEN_KINDS.player]: { media: MediaItem }
}

export type ScreenKind = keyof ScreenParams

// A screen on the stack: its kind and what it was opened with.
export type Screen<K extends ScreenKind = ScreenKind> = {
  [P in K]: { kind: P } & ScreenParams[P]
}[K]

export const HOME_SCREEN = { kind: SCREEN_KINDS.home } as const satisfies Screen
