import type { MediaItem, TitleRequestAsk } from '@raven/core'

export const SCREEN_KINDS = {
  home: 'home',
  item: 'item',
  player: 'player',
  requests: 'requests',
  requestTitle: 'requestTitle',
} as const

// What each screen is opened with.
type ScreenParams = {
  [SCREEN_KINDS.home]: Record<never, never>
  [SCREEN_KINDS.item]: { itemId: number }
  [SCREEN_KINDS.player]: { media: MediaItem }
  [SCREEN_KINDS.requests]: Record<never, never>
  // A movie or show no library holds yet, on its own page, where it can be requested.
  [SCREEN_KINDS.requestTitle]: { ask: TitleRequestAsk }
}

export type ScreenKind = keyof ScreenParams

// A screen on the stack: its kind and what it was opened with.
export type Screen<K extends ScreenKind = ScreenKind> = {
  [P in K]: { kind: P } & ScreenParams[P]
}[K]

export const HOME_SCREEN = { kind: SCREEN_KINDS.home } as const satisfies Screen

export const REQUESTS_SCREEN = { kind: SCREEN_KINDS.requests } as const satisfies Screen
