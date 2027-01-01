import type { FilmographyDepartment, MediaItem, TitleRequestAsk, UpcomingShelf } from '@raven/core'
import type { SettingsSectionId } from '@raven/ui/settings'

export const SCREEN_KINDS = {
  home: 'home',
  item: 'item',
  player: 'player',
  requests: 'requests',
  requestShelf: 'requestShelf',
  requestTitle: 'requestTitle',
  streams: 'streams',
  settings: 'settings',
  search: 'search',
  person: 'person',
} as const

// What each screen is opened with.
type ScreenParams = {
  [SCREEN_KINDS.home]: Record<never, never>
  // A title's page, and the director whose page it was left for, so Back lands on their name.
  [SCREEN_KINDS.item]: { itemId: number; director?: number }
  [SCREEN_KINDS.player]: { media: MediaItem }
  [SCREEN_KINDS.requests]: Record<never, never>
  // One of Discover's shelves on a page of its own, and the key of the card it was last left from; null until a title is opened.
  [SCREEN_KINDS.requestShelf]: { shelf: UpcomingShelf; leftFrom: string | null }
  // A movie or show on its own page, where it can be requested, or opened in the library that holds it; `director` as an item's page has it.
  [SCREEN_KINDS.requestTitle]: { ask: TitleRequestAsk; director?: number }
  // Who is streaming now, the owner's alone.
  [SCREEN_KINDS.streams]: Record<never, never>
  // Settings, on the section last opened; null until one is.
  [SCREEN_KINDS.settings]: { section: SettingsSectionId | null }
  // The search through every library: what it last asked for, and the key of the card it was left from; null until one is opened.
  [SCREEN_KINDS.search]: { query: string; leftFrom: string | null }
  // Someone's work, the kind of it their films open on, and the key of the card their page was last left from.
  [SCREEN_KINDS.person]: {
    personId: number
    department: FilmographyDepartment
    leftFrom: string | null
  }
}

export type ScreenKind = keyof ScreenParams

// A screen on the stack: its kind and what it was opened with.
export type Screen<K extends ScreenKind = ScreenKind> = {
  [P in K]: { kind: P } & ScreenParams[P]
}[K]

export const HOME_SCREEN = { kind: SCREEN_KINDS.home } as const satisfies Screen

export const REQUESTS_SCREEN = { kind: SCREEN_KINDS.requests } as const satisfies Screen

export const STREAMS_SCREEN = { kind: SCREEN_KINDS.streams } as const satisfies Screen

export const SETTINGS_SCREEN = {
  kind: SCREEN_KINDS.settings,
  section: null,
} as const satisfies Screen

export const SEARCH_SCREEN = {
  kind: SCREEN_KINDS.search,
  query: '',
  leftFrom: null,
} as const satisfies Screen
