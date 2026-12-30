import type { MediaItem, TitleRequestAsk, UpcomingShelf } from '@raven/core'

export const SCREEN_KINDS = {
  home: 'home',
  item: 'item',
  player: 'player',
  requests: 'requests',
  requestShelf: 'requestShelf',
  requestTitle: 'requestTitle',
  streams: 'streams',
  account: 'account',
  search: 'search',
  person: 'person',
} as const

// What each screen is opened with.
type ScreenParams = {
  [SCREEN_KINDS.home]: Record<never, never>
  [SCREEN_KINDS.item]: { itemId: number }
  [SCREEN_KINDS.player]: { media: MediaItem }
  [SCREEN_KINDS.requests]: Record<never, never>
  // One of Discover's shelves on a page of its own, and the key of the card it was last left from; null until a title is opened.
  [SCREEN_KINDS.requestShelf]: { shelf: UpcomingShelf; leftFrom: string | null }
  // A movie or show no library holds yet, on its own page, where it can be requested.
  [SCREEN_KINDS.requestTitle]: { ask: TitleRequestAsk }
  // Who is streaming now, the owner's alone.
  [SCREEN_KINDS.streams]: Record<never, never>
  // Who this TV is signed in as, and Sign out.
  [SCREEN_KINDS.account]: Record<never, never>
  // The search through every library: what it last asked for, and the key of the card it was left from; null until one is opened.
  [SCREEN_KINDS.search]: { query: string; leftFrom: string | null }
  // Someone's titles in the libraries, and the key of the card their page was last left from.
  [SCREEN_KINDS.person]: { personId: number; leftFrom: string | null }
}

export type ScreenKind = keyof ScreenParams

// A screen on the stack: its kind and what it was opened with.
export type Screen<K extends ScreenKind = ScreenKind> = {
  [P in K]: { kind: P } & ScreenParams[P]
}[K]

export const HOME_SCREEN = { kind: SCREEN_KINDS.home } as const satisfies Screen

export const REQUESTS_SCREEN = { kind: SCREEN_KINDS.requests } as const satisfies Screen

export const STREAMS_SCREEN = { kind: SCREEN_KINDS.streams } as const satisfies Screen

export const ACCOUNT_SCREEN = { kind: SCREEN_KINDS.account } as const satisfies Screen

export const SEARCH_SCREEN = {
  kind: SCREEN_KINDS.search,
  query: '',
  leftFrom: null,
} as const satisfies Screen
