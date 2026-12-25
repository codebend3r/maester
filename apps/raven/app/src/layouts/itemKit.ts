import type { MarkTone } from '@raven/ui/headless'
import type { IconName } from '@raven/ui/iconDrawings'
import type { ReactNode } from 'react'
import type { AccessibilityRole, AccessibilityState } from 'react-native'
import { BUTTON_TONES, type ButtonTone } from '@raven/native/headless'

import type { ShelfCard, StudioFace } from '@/queries/cards'
import { ART_PLACES, type EpisodeRow, type ItemHero, type ItemPage } from '@/queries/itemPage'
import type { RouteTarget } from '@/routes'

// The most cells a phone's panel, the scores' or the marks', keeps on one line, and how many each line holds past that.
export const PANEL_ROW_MOST = 3
const PANEL_ROW_SPLIT = 2

// How far a mark is on, as React Native says it to a screen reader: on, off, or `mixed`.
export type CheckState = NonNullable<AccessibilityState['checked']>

/**
 * What an action on an item's page is: Play, a mark the viewer turns on and off, a link to
 * another page (an episode's show and season), or the way to the title's studio, by its logo.
 */
export const ITEM_ACTIONS = {
  play: 'play',
  option: 'option',
  toggle: 'toggle',
  link: 'link',
  studio: 'studio',
} as const

// What every action shares: its icon, what it is called aloud, and the few words beside the icon, if any.
type ActionFace = {
  key: string
  icon: IconName
  label: string
  // What stands beside the icon: a time, a code, a name; null for the icon alone.
  text: string | null
  onPress: () => void
  // Whether what it started is under way: a turning ring stands in for its icon. Left out for none.
  isBusy?: boolean
}

// The way to the studio behind a title, or back to the one the title was opened from.
export type StudioAction = ActionFace & {
  kind: typeof ITEM_ACTIONS.studio
  studio: StudioFace
  isBack: boolean
}

export type ItemAction =
  | (ActionFace & { kind: typeof ITEM_ACTIONS.play })
  // Another way to play, beside the one the page is for: Play from the beginning.
  | (ActionFace & { kind: typeof ITEM_ACTIONS.option })
  | (ActionFace & {
      kind: typeof ITEM_ACTIONS.toggle
      // Whether the mark is on; `mixed` for a show or season only partly watched.
      isOn: CheckState
      // Whether the mark cannot be turned on now, as Binge once three other shows are; it still takes the focus, and its label says why.
      isDisabled: boolean
    })
  | (ActionFace & { kind: typeof ITEM_ACTIONS.link })
  | StudioAction

// The account's own mark for the title, from 0 to 100, and the pick that gives, changes or takes it back.
export type ItemRating = { value: number | null; onChoose: (rating: number | null) => void }

// The viewer's own marks a status panel's cell toggles, in the order the panel shows them.
export const ITEM_MARKS = { watched: 'watched', binge: 'binge', favourite: 'favourite' } as const

export type ItemMarkKind = (typeof ITEM_MARKS)[keyof typeof ITEM_MARKS]

// One of the viewer's own marks as a status panel's cell: its icon and word over its caption, pressed to toggle it.
export type ItemMark = {
  kind: ItemMarkKind
  // The words under the value, set in capitals: "Watched".
  caption: string
  // What the cell is called aloud, which says what pressing it does.
  label: string
  icon: IconName
  // The word beside the icon: "All", "No", "On", "45%"; null for the icon alone, as a favourite's heart.
  word: string | null
  tone: MarkTone
  // How far through a video in progress is, from 0 to 1, drawn as a small ring in the icon's place; null otherwise.
  progress: number | null
  isOn: CheckState
  // Whether the mark cannot be turned on now, as Binge once the list is full; its label says why.
  isDisabled: boolean
  onPress: () => void
}

export type ItemLayoutProps = {
  page: ItemPage
  // The account's mark for a title it can rate; null on a page with none, as a person's.
  rating: ItemRating | null
  // The viewer's other marks, each a cell of the status panel after the rating's; none on a page with none.
  marks: ItemMark[]
  // Play, when the page knows what it starts, an episode's Next, then the other ways to play and Download.
  actions: ItemAction[]
  // The way up from an episode to its show and its season, and to a title's studio, on a row of their own.
  links: ItemAction[]
  /**
   * Whether what Play starts is still being read, as a show's next episode is. A TV draws no
   * action and no row until it is known, so Play is there to take the opening focus.
   */
  isPlayPending: boolean
  onOpen: (target: RouteTarget) => void
  onBack: () => void
}

export type ItemNoticeProps = { notice: string; onBack: () => void }

// An item's page, which each platform lays out and drives its own way.
export type ItemKit = {
  ItemLayout: (props: ItemLayoutProps) => ReactNode
  // The page's frame with only a line in it: while the item is read, or when it is not there.
  ItemNotice: (props: ItemNoticeProps) => ReactNode
}

export const ITEM_HEADINGS = {
  file: 'File',
  versions: 'Versions',
  episodes: 'Episodes',
} as const

// What a version's Play is called aloud: "Play Busboys (2026).mkv".
export const playLabelOf = (fileName: string): string => `Play ${fileName}`

// What marks an episode watched on its row, and what it is called aloud.
export const WATCHED_MARK = '✓ Watched'
const WATCHED_WORD = 'Watched'

// An episode row as it is read out: "E2 · Half Loop, 18 Feb 2022 · 55m, Watched".
export const episodeLabelOf = (episode: EpisodeRow): string =>
  [episode.title, episode.line, episode.isWatched ? WATCHED_WORD : null]
    .filter((part): part is string => part !== null)
    .join(', ')

// A studio's link stands on its own colour, so it takes the quiet tone.
const LINK_TONES = {
  [ITEM_ACTIONS.link]: BUTTON_TONES.ghost,
  [ITEM_ACTIONS.studio]: BUTTON_TONES.quiet,
} as const

/**
 * How an action's button looks and is read out: Play filled as the one action the page is for,
 * a mark as a checkbox in the quiet tone, filled while it is on, a link in the ghost tone, and a
 * studio's on its own colour. Each shows its icon, with its few words beside it where it has any.
 */
export const actionLookOf = (
  action: ItemAction,
): {
  tone: ButtonTone
  role: AccessibilityRole
  state: AccessibilityState | undefined
  icon: IconName
  text: string | null
  // Drawn faint: a mark that cannot be turned on now.
  isDisabled: boolean
} => {
  const { icon, text } = action
  switch (action.kind) {
    case ITEM_ACTIONS.play:
      return {
        tone: BUTTON_TONES.primary,
        role: 'button',
        state: undefined,
        icon,
        text,
        isDisabled: false,
      }
    case ITEM_ACTIONS.option:
      return {
        tone: BUTTON_TONES.quiet,
        role: 'button',
        state: undefined,
        icon,
        text,
        isDisabled: false,
      }
    case ITEM_ACTIONS.toggle:
      return {
        tone: action.isOn === true ? BUTTON_TONES.primary : BUTTON_TONES.quiet,
        role: 'checkbox',
        state: { checked: action.isOn, disabled: action.isDisabled },
        icon,
        text,
        isDisabled: action.isDisabled,
      }
    case ITEM_ACTIONS.link:
    case ITEM_ACTIONS.studio:
      return {
        tone: LINK_TONES[action.kind],
        role: 'link',
        state: undefined,
        icon,
        text,
        isDisabled: false,
      }
    default: {
      const unknown: never = action
      return unknown
    }
  }
}

// A line of facts, as the web's dotted list reads.
export const dotted = (parts: readonly string[]): string => parts.join(' · ')

// The heading's facts on one line, its content rating last.
export const heroFactsOf = (hero: ItemHero): string =>
  dotted([...hero.facts, ...(hero.rating === null ? [] : [hero.rating])])

// How the heading sets its title: as the item's own title art, or in type.
export const TITLE_LOOKS = { art: 'art', words: 'words' } as const

export type TitleLook = (typeof TITLE_LOOKS)[keyof typeof TITLE_LOOKS]

// The title as art where the item's own title art stands in its place, else in type.
export const titleLookOf = (logo: ItemHero['logo']): TitleLook =>
  logo !== null && logo.place === ART_PLACES.title ? TITLE_LOOKS.art : TITLE_LOOKS.words

// The heading's picture as a card draws it: its poster or still, with where a video stopped along its foot and its check once watched.
export const heroPictureOf = (
  hero: ItemHero,
): Pick<ShelfCard, 'title' | 'shape' | 'picture' | 'progress' | 'check'> => ({
  title: hero.title,
  shape: hero.poster.shape,
  picture: hero.poster.picture,
  progress: hero.spot?.fraction ?? 0,
  check: hero.check,
})

// Hooks for the render tests and the end to end flows to find a part of the page by.
export const ITEM_TEST_IDS = {
  backdrop: 'item-backdrop',
  rating: 'item-mark-rating',
  pictureProgress: 'item-picture-progress',
  pictureCheck: 'item-picture-watched',
  timeLeft: 'item-time-left',
} as const

// Each mark's cell, for the same.
export const MARK_TEST_IDS = {
  [ITEM_MARKS.watched]: 'item-mark-watched',
  [ITEM_MARKS.binge]: 'item-mark-binge',
  [ITEM_MARKS.favourite]: 'item-mark-favourite',
} as const satisfies Record<ItemMarkKind, string>

type PanelRowsOfProps<Cell> = { cells: readonly Cell[]; isStacked: boolean }

/**
 * A panel's cells as the lines it draws them on: one line, or, stacked on a phone, four cells
 * as two lines of two, so no cell is narrower than its words.
 */
export const panelRowsOf = <Cell>({ cells, isStacked }: PanelRowsOfProps<Cell>): Cell[][] =>
  isStacked && cells.length > PANEL_ROW_MOST
    ? [cells.slice(0, PANEL_ROW_SPLIT), cells.slice(PANEL_ROW_SPLIT)]
    : [[...cells]]

// The names the item page's own picture gives its progress line and its check.
export const HERO_PICTURE_IDS = {
  progress: ITEM_TEST_IDS.pictureProgress,
  check: ITEM_TEST_IDS.pictureCheck,
} as const
