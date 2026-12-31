import {
  LIBRARY_VIEWS,
  type LibrarySettings,
  type LibraryView,
  type MediaItem,
  type PosterEntry,
  type ShowEntry,
  groupMedia,
  listsShows,
  plural,
  showSortBadgeFact,
  sortBadgeFact,
  unmatchedShowsOf,
} from '@raven/core'

import {
  CARD_SHAPES,
  type CardShape,
  type Pictures,
  type ShelfCard,
  frameCard,
  libraryVideoCard,
  showCard,
  showPanelCard,
  showRowWords,
  videoRowWords,
  videoShapeFor,
} from '@/queries/cards'
import { LIBRARY_GRID_COPY } from '@/queries/copy'
import { continueCard } from '@/queries/homeShelves'
import type { ShowArts } from '@/queries/showArt'
import { sortBadgeOf } from '@/queries/sortBadge'
import type { RouteTarget } from '@/routes'

// A place in a library's listing: its entry once the page holding it is read, null until then.
type Slot<Entry> = Entry | null

/**
 * What a library lists, whatever its type: a TV library's shows and the files no show was found
 * for, or its files, each in its place in the listing whether or not its page is read yet.
 */
export type Listing = { shows: readonly Slot<ShowEntry>[]; files: readonly Slot<MediaItem>[] }

// A place in a grid whose card is not read yet, drawn as an empty card its size.
export type WaitingCell = { key: string; shape: CardShape; isWaiting: true }

// What a grid draws in a card's place: the card, or the empty one while its page is read.
export type GridCell = ShelfCard | WaitingCell

export const isWaitingCell = (cell: GridCell): cell is WaitingCell => 'isWaiting' in cell

export const isReadCell = (cell: GridCell): cell is ShelfCard => !isWaitingCell(cell)

// Where a section's heading leads, what it says aloud, and how many whole rows of its cards the section itself shows.
export type SectionWay = { target: RouteTarget; label: string; rows: number }

/**
 * What a run's cards are drawn as whatever the view: as the view lays cards out (`cards`), as
 * panels, the web's wide show cards, the poster beside its words on a wash of its own colours,
 * which a TV library's shows in the grid view are, or as the studios' tiles, each a logo.
 */
export const CARD_FACES = { cards: 'cards', panels: 'panels', studios: 'studios' } as const

export type CardFaces = (typeof CARD_FACES)[keyof typeof CARD_FACES]

// The faces of a size of their own, whatever the view.
export type SizedFace = Exclude<CardFaces, typeof CARD_FACES.cards>

/**
 * What stands over a section: a heading that leads to a page of its own, as Requests' shelves have,
 * which never folds; a bucket's; or none.
 */
type SectionHeading = { title: string; way: SectionWay } | { title: string | null; way?: undefined }

/**
 * One run of a library's grid. A section with a title is a bucket, folded until opened, as the
 * web's are, unless its heading leads to a page of its own; the one untitled section of a plain
 * grid is always open. A library's paged run holds a cell for every place in its listing, read or
 * not.
 */
export type GridSection<Cell extends GridCell = ShelfCard> = SectionHeading & {
  key: string
  count: string | null
  shape: CardShape
  cards: Cell[]
  // What its cards are drawn as; left out, as the view lays cards out.
  faces?: CardFaces
}

/**
 * The keys of the sections a listing always has the one of: a plain grid's, or a TV library's
 * shows.
 */
const SECTION_KEYS = { all: 'all', shows: 'shows', continue: 'continue' } as const

// What a paged run's cells are keyed by: their place, so a card keeps its key as its page is read.
const SLOT_KEY_PREFIX = 'slot:'

// The key of the cell at `at` in a library's paged run.
export const slotKeyOf = (at: number): string => `${SLOT_KEY_PREFIX}${at}`

/**
 * The place in its listing of a paged run's cell, read back off its key; null for any other
 * card's key.
 */
export const slotOfKey = (key: string): number | null => {
  if (!key.startsWith(SLOT_KEY_PREFIX)) return null
  const at = Number(key.slice(SLOT_KEY_PREFIX.length))
  return Number.isSafeInteger(at) ? at : null
}

const isRead = <Entry>(slot: Slot<Entry>): slot is Entry => slot !== null

type SlotCellsProps<Entry> = {
  slots: readonly Slot<Entry>[]
  shape: CardShape
  cardOf: (entry: Entry) => ShelfCard
}

// A paged run's cells: each read entry's card, keyed by its place, and an empty card for the rest.
const slotCells = <Entry>({ slots, shape, cardOf }: SlotCellsProps<Entry>): GridCell[] =>
  slots.map((slot, at) =>
    slot === null
      ? { key: slotKeyOf(at), shape, isWaiting: true }
      : { ...cardOf(slot), key: slotKeyOf(at) },
  )

type ContinueSectionsOfProps = Pictures & { entries: readonly PosterEntry[]; arts: ShowArts }

/**
 * A library's Continue watching page: its videos with a saved spot, the most recently watched
 * first, as wide cards like Home's shelf, in one open run; none at all with nothing in progress.
 */
export const continueSectionsOf = ({
  entries,
  arts,
  ...pictures
}: ContinueSectionsOfProps): GridSection[] =>
  entries.length === 0
    ? []
    : [
        {
          key: SECTION_KEYS.continue,
          title: null,
          count: null,
          shape: CARD_SHAPES.wide,
          cards: entries.map((entry) => continueCard({ entry, arts, ...pictures })),
        },
      ]

type Cards = Pictures & { settings: LibrarySettings; now: Date }

type FileCardOfProps = Cards & { media: MediaItem }

// A library's video as its type draws it, saying what it is sorted by, with its row's facts.
const fileCardOf = ({ settings, now, media, ...pictures }: FileCardOfProps): ShelfCard => {
  const order = { sort: settings.sort, now }
  const words = videoRowWords({ media, source: settings.ratingsSource })
  return {
    ...libraryVideoCard({ kind: settings.kind, media, order, ...pictures }),
    ...words,
    sortBadge: sortBadgeOf({
      settings,
      score: words.rowScore,
      fact: sortBadgeFact({ media, ...order }),
    }),
  }
}

const videos = (n: number): string => plural({ n, ...LIBRARY_GRID_COPY.videos })

type FileSectionsProps = Cards & { files: readonly Slot<MediaItem>[] }

/**
 * A library of files: one run with a cell for every place in its listing, or the grouped view's
 * buckets, as the web's `MediaGroups` cuts them, which only a listing read whole is laid out in.
 */
const fileSections = ({ files, ...cards }: FileSectionsProps): GridSection<GridCell>[] => {
  const shape = videoShapeFor(cards.settings.kind)
  if (cards.settings.view !== LIBRARY_VIEWS.grouped) {
    return [
      {
        key: SECTION_KEYS.all,
        title: null,
        count: null,
        shape,
        cards: slotCells({
          slots: files,
          shape,
          cardOf: (media) => fileCardOf({ media, ...cards }),
        }),
      },
    ]
  }
  return groupMedia({ items: files.filter(isRead), by: cards.settings.groupBy }).map((group) => ({
    key: `group:${group.key}`,
    title: group.label,
    count: videos(group.items.length),
    shape,
    cards: group.items.map((media) => fileCardOf({ media, ...cards })),
  }))
}

type ShowSectionsProps = Cards & Listing

// The views the web draws a TV library's shows in as wide show cards: the grid, which the grouped view is for shows.
const PANEL_VIEWS: ReadonlySet<LibraryView> = new Set([LIBRARY_VIEWS.grid, LIBRARY_VIEWS.grouped])

/**
 * A TV library: its shows, one open run, then each show folder whose files no show was found
 * for, a bucket each, as the web's Not matched tab lists them. In the grid view the shows are
 * panels, as the web's wide show cards.
 */
const showSections = ({
  shows,
  files,
  settings,
  now,
  ...pictures
}: ShowSectionsProps): GridSection<GridCell>[] => {
  const order = { sort: settings.sort, now }
  const hasPanels = PANEL_VIEWS.has(settings.view)
  const showCardOf = hasPanels ? showPanelCard : showCard
  const showRun: GridSection<GridCell> = {
    key: SECTION_KEYS.shows,
    title: null,
    count: null,
    shape: CARD_SHAPES.poster,
    faces: hasPanels ? CARD_FACES.panels : CARD_FACES.cards,
    cards: slotCells({
      slots: shows,
      shape: CARD_SHAPES.poster,
      cardOf: (entry) => {
        const words = showRowWords({ entry, source: settings.ratingsSource })
        return {
          ...showCardOf({ entry, order, ...pictures }),
          ...words,
          sortBadge: sortBadgeOf({
            settings,
            score: words.rowScore,
            fact: showSortBadgeFact({ entry, ...order }),
          }),
        }
      },
    }),
  }
  const shown: GridSection<GridCell>[] = shows.length === 0 ? [] : [showRun]
  const folders = unmatchedShowsOf(files.filter(isRead)).map((folder) => ({
    key: `folder:${folder.key}`,
    title: folder.title,
    count: LIBRARY_GRID_COPY.notMatched(
      plural({ n: folder.files.length, ...LIBRARY_GRID_COPY.episodes }),
    ),
    shape: CARD_SHAPES.wide,
    cards: folder.files.map((media) => ({
      ...frameCard({ media, order, ...pictures }),
      ...videoRowWords({ media, source: settings.ratingsSource }),
    })),
  }))
  return [...shown, ...folders]
}

type LibrarySectionsOfProps = Cards & { listing: Listing }

/**
 * A library's listing as its grid lays it out, by its settings, which are already coherent
 * with its type, so a TV library is never grouped. A TV library's `files` are the files no show
 * was found for, every one of them read.
 */
export const librarySectionsOf = ({
  listing,
  ...cards
}: LibrarySectionsOfProps): GridSection<GridCell>[] =>
  listsShows(cards.settings.kind)
    ? showSections({ ...listing, ...cards })
    : fileSections({ files: listing.files, ...cards })
