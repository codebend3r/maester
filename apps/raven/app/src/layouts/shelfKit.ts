import { type LibraryIconName, SHELF_ORDER_COPY, SHELF_TOGGLE_COPY } from '@raven/core'
import { type IconName, SHELF_ORDER_ICONS } from '@raven/ui/iconDrawings'
import type { ReactNode } from 'react'

import { LOCKED_LIBRARY_COPY } from '@/layouts/copy'
import type { BingeCard } from '@/queries/bingeCards'
import type { ShelfCard } from '@/queries/cards'
import type { ShelfView } from '@/queries/homeShelves'
import type { RouteTarget } from '@/routes'

/**
 * A pinned library as the side menu lists it, on whichever server holds it: with the icon it
 * wears there on the web, whether it is locked behind the PIN, which the web marks with a lock
 * and so does the menu, and its server, which a press on one elsewhere switches to.
 */
export type MenuLibrary = {
  // Unique across servers, as two servers may each have a library 3.
  key: string
  id: number
  name: string
  icon: LibraryIconName
  isLocked: boolean
  // The id its server is listed under.
  serverId: string
  // Its server's name, in very small type under its own, while the account keeps several servers.
  serverName: string | null
}

type MenuRowLabelOfProps = { label: string; isLocked: boolean }

// What a side menu's row is called aloud: a locked library's says so, "Films, locked".
export const menuRowLabelOf = ({ label, isLocked }: MenuRowLabelOfProps): string =>
  isLocked ? LOCKED_LIBRARY_COPY.lockedRow(label) : label

export type ShelvesProps = {
  title: string
  // A line in place of the shelves: while they load, when they fail, or when there are none.
  notice: string | null
  /**
   * Whether the first shelf is one that fills the page to its edges on a TV (Binge's panels),
   * which then stands at the very top, with no title row over it.
   */
  isFullBleed?: boolean
  // Whether that first shelf is Binge's, whose panels reach the page's top and take the remote there.
  isBingeFirst?: boolean
  // Opens the search through every library.
  onSearch: () => void
  // Opens Settings.
  onSettings: () => void
  // The pinned libraries on every server, in the order the web's side menu lists them.
  libraries: readonly MenuLibrary[]
  // Opens a library from a shelf, on the server in use.
  onOpenLibrary: (libraryId: number) => void
  // Opens a pinned library from the side menu, switching to its server first.
  onOpenPinned: (library: MenuLibrary) => void
  children: ReactNode
}

// What a press on a shelf opens: a card, or the page its title names.
export type ShelfOpened = Pick<ShelfCard, 'target'>

export type ShelfProps = {
  shelf: ShelfView
  // Goes where a card leads, or the title of a shelf that names a page of its own.
  onOpen: (opened: ShelfOpened) => void
  // Opens the library a library shelf's title names.
  onOpenLibrary: (libraryId: number) => void
  // Opens every video in progress, from a grid that holds more than it shows.
  onOpenContinue: () => void
  // Turns a library shelf to its other order, from its toggle; a shelf with no `order` has none.
  onTurnOrder?: (libraryId: number) => void
  // The shelf the screen opens on: its first card takes focus first, on a TV.
  isFirst?: boolean
}

export type BingeShelfProps = {
  cards: readonly BingeCard[]
  // Goes where a card or its title art leads: the player, or the show's page.
  onOpen: (target: RouteTarget) => void
  // Whether the screen opens on the first card, on a TV.
  isFirst: boolean
}

// One of the Binge page's lists: its rows under its heading, as a band of its own on a TV.
export type BingeRowsProps = BingeShelfProps & { heading: string; band: string }

// A page of shelves other than Home: its name, the way back, and a word in Young Serif where there is nothing to shelve.
export type ShelfPageProps = {
  title: string
  onBack: () => void
  // Set in Young Serif in place of the shelves while there are none; null while there are some.
  note: string | null
  children: ReactNode
}

// Home's pieces, which each platform lays out and drives its own way.
export type ShelfKit = {
  Shelves: (props: ShelvesProps) => ReactNode
  Shelf: (props: ShelfProps) => ReactNode
  BingeShelf: (props: BingeShelfProps) => ReactNode
  // The Binge page's list, the web's: a row a show, with how much of it is watched.
  BingeRows: (props: BingeRowsProps) => ReactNode
  ShelfPage: (props: ShelfPageProps) => ReactNode
}

// A library shelf's order toggle: what it shows and says, and what a press does.
export type ShelfOrderToggle = {
  icon: IconName
  text: string
  label: string
  onTurn: () => void
}

type ShelfOrderToggleOfProps = Pick<ShelfProps, 'shelf' | 'onTurnOrder'>

// The toggle a library shelf on Home carries beside its title, or null for any other shelf.
export const shelfOrderToggleOf = ({
  shelf,
  onTurnOrder,
}: ShelfOrderToggleOfProps): ShelfOrderToggle | null => {
  const { order, libraryId, title } = shelf
  if (order === null || libraryId === null || onTurnOrder === undefined) return null
  return {
    icon: SHELF_ORDER_ICONS[order],
    text: SHELF_ORDER_COPY[order],
    label: SHELF_TOGGLE_COPY.label({ name: title, order }),
    onTurn: () => onTurnOrder(libraryId),
  }
}

type SeeAllOfProps = Pick<ShelfProps, 'shelf' | 'onOpen' | 'onOpenLibrary' | 'onOpenContinue'>

type SeeAll = () => void

// Where a shelf's title leads: a page of its own, its library, every video in progress, or nowhere.
export const seeAllOf = ({
  shelf,
  onOpen,
  onOpenLibrary,
  onOpenContinue,
}: SeeAllOfProps): SeeAll | null => {
  const { libraryId, page } = shelf
  if (page !== undefined) return () => onOpen(page)
  if (libraryId !== null) return () => onOpenLibrary(libraryId)
  return shelf.hasMore ? onOpenContinue : null
}

/**
 * The Binge section's rows on a tablet, as the web lays it out: the first show across
 * the whole width, the rest side by side under it.
 */
export const bingeRowsOf = (cards: readonly BingeCard[]): (readonly BingeCard[])[] => {
  const [first, ...rest] = cards
  if (first === undefined) return []
  return rest.length === 0 ? [[first]] : [[first], rest]
}

export const NOTHING_HERE = 'Nothing here yet.'

// Whether a shelf waits for its cards, has cards to draw, or only its line saying it has none.
export const SHELF_STATES = { waiting: 'waiting', empty: 'empty', filled: 'filled' } as const

export type ShelfState = (typeof SHELF_STATES)[keyof typeof SHELF_STATES]

export const shelfStateOf = (shelf: ShelfView): ShelfState => {
  if (shelf.waitingFor !== null) return SHELF_STATES.waiting
  return shelf.cards.length === 0 ? SHELF_STATES.empty : SHELF_STATES.filled
}

// The way on from a shelf, and what it is called aloud: "See all in Films", or "See all: Starring Keanu Reeves".
export const SEE_ALL = 'See all'

type SeeAllWordsOfProps = Pick<ShelfView, 'page'>

export const seeAllWordsOf = ({ page }: SeeAllWordsOfProps): string => page?.seeAll ?? SEE_ALL

type SeeAllLabelOfProps = Pick<ShelfView, 'title' | 'page'>

export const seeAllLabelOf = ({ title, page }: SeeAllLabelOfProps): string =>
  page === undefined ? `${SEE_ALL} in ${title}` : `${page.seeAll}: ${title}`

// The way into the search through every library, and what it is called aloud.
export const SEARCH_EVERY_LIBRARY = { text: 'Search', label: 'Search every library' } as const

// The side menu's heading over the pinned libraries, as the web's.
export const PINNED_HEADING = 'Pinned'

// The side menu's foot on a TV: the toggle that folds it to its icons, and back.
export const MENU_FOOT = {
  pin: 'Keep menu open',
  unpin: 'Fold menu away',
} as const

// The way into Settings, and what it is called aloud.
export const SETTINGS_ENTRY = { label: 'Settings' } as const

// How far a pinned library's server stands back from the quiet text around it: as far as every theme still reads at 4.5 to 1.
export const SERVER_NAME_OPACITY = 0.9
