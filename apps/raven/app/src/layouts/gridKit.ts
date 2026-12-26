import { type JumpScale, LIBRARY_VIEWS, type LibraryIconName, type LibraryView } from '@raven/core'
import type { IconName } from '@raven/ui/iconDrawings'
import type { ReactElement, ReactNode } from 'react'

import type { PageNotice } from '@/layouts/loadingKit'
import type { ShelfCard } from '@/queries/cards'
import { CARD_FACES, type CardFaces, type GridCell, type GridSection } from '@/queries/libraryGrid'

/**
 * One of a library's pages, as the touch grid draws its way there: a row of the rail, a pill or
 * a line of the picker's sheet.
 */
export type GridPage = {
  key: string
  // What it is called: "In progress".
  name: string
  // What its press is called aloud: "Show In progress".
  label: string
  icon: IconName
  // How many it holds, where the screen already knows; null where it would cost a read.
  count: number | null
  // The page open now.
  isOn: boolean
  onPress: () => void
}

// The buttons beside a library's name, which play from it.
export const GRID_ACTIONS = { shuffle: 'shuffle' } as const

// A button beside the library's name, which plays from it: Shuffle.
export type GridAction = {
  key: (typeof GRID_ACTIONS)[keyof typeof GRID_ACTIONS]
  // The words a TV's plate and a tablet's chip show; on a phone the button is its icon alone.
  label: string
  icon: IconName
  accessibilityLabel: string
  onPress: () => void
}

// What a list read a page at a time says at its foot: that its next page is on its way, or that reading it failed.
export const GRID_MORES = { loading: 'loading', failed: 'failed' } as const

export type GridMore =
  | { kind: typeof GRID_MORES.loading; label: string }
  | { kind: typeof GRID_MORES.failed; message: string; onRetry: () => void }

export type GridProps = {
  title: string
  // The library's icon, the one the side menu's pinned row wears; null while no library is known.
  icon: LibraryIconName | null
  // What the library is and holds: "Movies, 1,204 videos".
  line: string | null
  // In place of the cards: the loading mark while they load, else a line when they fail or there are none.
  notice: PageNotice | null
  // The library's search box, over the pickers.
  search: ReactNode
  // The pickers over the cards.
  toolbar: ReactNode
  /**
   * A TV's own row under the name, for a page that searches there: the studios', whose toolbar is
   * full of a library's pages, and Requests', which looks through what no library holds, as Home's
   * search cannot. The touch grid has `search` and `toolbar`.
   */
  finder?: ReactNode
  /**
   * The library's pages, which a screen hands only a grid that draws them itself (`canDrawPages`):
   * the touch grid lays them out, with the rest of the library's controls, by the window's
   * width (`libraryLayoutOf`). With none, the header is the plain one and the toolbar reaches them.
   */
  pages?: readonly GridPage[]
  // The buttons that play from the library, beside its name where the grid draws its pages.
  actions?: readonly GridAction[]
  // The toolbar's far end where the grid draws its pages: the view's pickers, then Lock.
  ends?: ReactNode
  // Whether the search box holds text, so a phone's library, which keeps the box behind a button, shows it.
  isSearched?: boolean
  sections: GridSection<GridCell>[]
  /**
   * What the touch grid draws under its header in place of cards, for a page whose entries are no
   * cards: a library's downloads. A TV lists no such page, and its grid draws none.
   */
  body?: ReactElement
  view: LibraryView
  /**
   * Whether the posters are Requests', whose words say what the picture does not: the day a title
   * comes out, its scores and where its request stands. They stand wide enough to read those, and
   * keep them on a TV too, where a library's posters are the picture alone.
   */
  hasPosterCaptions?: boolean
  /**
   * Whether a TV offers its size picker over the cards; left out, wherever the view draws cards.
   * The studios' tiles stand at one size.
   */
  hasSizes?: boolean
  // What stands at the list's foot while its next page is read, or once that failed; none for a list with no more on its way.
  more?: GridMore | null
  // The strip that jumps through the order, as the web's; null for an order with none.
  jump: JumpScale | null
  // Goes where a card, or a section's heading with a page of its own, leads.
  onOpen: (opened: Pick<ShelfCard, 'target'>) => void
  onBack: () => void
  /**
   * Told how many cards, from the first, are on or near the screen as the list scrolls, for a
   * page that reads what its cards wear only for those.
   */
  onCardsReached?: (count: number) => void
  /**
   * Told the keys of the cards on or near the screen whenever they change, as the list scrolls
   * or a jump lands, for a page that reads its listing a page at a time.
   */
  onCardsShown?: (keys: readonly string[]) => void
}

// A library's grid, which each platform lays out and drives its own way.
export type GridKit = {
  Grid: (props: GridProps) => ReactNode
  // Whether the grid draws a library's pages and actions itself, from `pages` and `actions`.
  canDrawPages: boolean
}

// The views that lay the cards out as rows of words, one card a row, rather than as cards.
const ROW_VIEW_LIST = [LIBRARY_VIEWS.list, LIBRARY_VIEWS.tiles] as const

export type RowView = (typeof ROW_VIEW_LIST)[number]

const ROW_VIEWS: ReadonlySet<LibraryView> = new Set(ROW_VIEW_LIST)

export const isRowView = (view: LibraryView): view is RowView => ROW_VIEWS.has(view)

// How a grid draws each card: as a row of words, as a card, as a panel, its poster beside its words, or as a studio's tile.
export const CARD_LAYOUTS = {
  rows: 'rows',
  cards: 'cards',
  panels: 'panels',
  studios: 'studios',
} as const

export type CardLayout = (typeof CARD_LAYOUTS)[keyof typeof CARD_LAYOUTS]

type CardLayoutOfProps = { view: LibraryView; faces: CardFaces }

// How a run of cards is drawn: as the panels or tiles its section asks for, else as its view lays cards out.
export const cardLayoutOf = ({ view, faces }: CardLayoutOfProps): CardLayout => {
  if (faces !== CARD_FACES.cards) return CARD_LAYOUTS[faces]
  return isRowView(view) ? CARD_LAYOUTS.rows : CARD_LAYOUTS.cards
}

// A section's heading as it is read out: "Matched, 3 videos".
export const headingLabelOf = (section: GridSection<GridCell>): string =>
  section.count === null ? (section.title ?? '') : `${section.title ?? ''}, ${section.count}`

// Turns a bucket's chevron to show whether it is open.
export const CHEVRONS = { open: '▾', shut: '▸' } as const

type PickerOption<K extends string> = {
  key: K
  label: string
  // The option's own drawing, which a run of buttons (`isSegmented`) wears in place of its word.
  icon?: IconName
}

export type PickerProps<K extends string> = {
  // What is being picked: "Sort".
  label: string
  // Drawn beside the text, the web's icon for the same control; decorative.
  icon: IconName
  options: readonly PickerOption<K>[]
  value: K
  onChoose: (key: K) => void
  // Hears a TV picker's list open and close, for a screen that must stay up while it is open.
  onOpenChange?: (isOpen: boolean) => void
  // Drawn over the video: the chip, and the sheet or list it opens, are dark in every theme.
  isOverPicture?: boolean
  /**
   * Drawn as its icon alone under the thumb, for a picker whose value is not worth showing
   * (View, Group by); Sort and Speed keep their word and their value. The spoken label is
   * unchanged, and the TV ignores it.
   */
  isIconOnly?: boolean
  /**
   * Drawn as a run of buttons, one an option, the chosen one filled, where a touch window is
   * wide enough for a library's rail (the views); a chip that opens the sheet anywhere else,
   * and the TV ignores it.
   */
  isSegmented?: boolean
}

export type ToolButtonProps = {
  // The words a TV's plate and an iPad's chip show; on a phone the button is its icon alone.
  label: string
  // Drawn beside the text, the web's icon for the same control; decorative.
  icon: IconName
  accessibilityLabel: string
  onPress: () => void
  // Filled in the primary tone and said as selected: the page a row of page buttons is on now.
  isOn?: boolean
  // Drawn over the video: dark in every theme.
  isOverPicture?: boolean
}

// The way back out of a picker without choosing.
export const CANCEL = 'Cancel'

// One line of a fold's sheet: ticked while it is the choice in use.
export type FoldChoice = { key: string; label: string; isOn: boolean; onPress: () => void }

export type ToolFoldProps = {
  // What the folded button and its sheet are called: "Sort".
  label: string
  // What the folded button says aloud: "Sort: Title".
  accessibilityLabel: string
  icon: IconName
  // The choice in use, written on the folded button beside its icon; left out, the button is its icon alone.
  text?: string
  // Every choice the tools inside offer, in one list, for the folded button's sheet.
  choices: readonly FoldChoice[]
  // The tools as they stand where there is room for them.
  children: ReactNode
  // A tool that stands beside the fold at every width, never inside its sheet: the sort's direction.
  beside?: ReactNode
}

/**
 * A toolbar's pieces: a picker, the platform's own, a plain button, and a fold, which stands a
 * few tools as one icon button on a phone-wide touch window and as themselves everywhere else.
 */
export type PickerKit = {
  Picker: <K extends string>(props: PickerProps<K>) => ReactNode
  ToolButton: (props: ToolButtonProps) => ReactNode
  ToolFold: (props: ToolFoldProps) => ReactNode
}

type ChosenLabelOfProps<K extends string> = Pick<PickerProps<K>, 'options' | 'value'>

// What the option chosen now is called: "Title".
export const chosenLabelOf = <K extends string>({
  options,
  value,
}: ChosenLabelOfProps<K>): string => options.find(({ key }) => key === value)?.label ?? ''

type PickerLabelOfProps<K extends string> = Pick<PickerProps<K>, 'label' | 'options' | 'value'>

type FoldLabelOfProps = {
  label: string
  // What its tools are set to now, in the order they stand.
  values: readonly string[]
}

// A folded button as it is read out, its tools' choices after its name: "View: Grouped, Genre".
export const foldLabelOf = ({ label, values }: FoldLabelOfProps): string =>
  `${label}: ${values.join(', ')}`

// A picker's button as it is read out: "Sort: Title".
export const pickerLabelOf = <K extends string>(props: PickerLabelOfProps<K>): string =>
  foldLabelOf({ label: props.label, values: [chosenLabelOf(props)] })
