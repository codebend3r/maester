import {
  BINGE_LIMIT,
  type BingeState,
  ITEM_TYPES,
  type ItemDetails,
  type ItemType,
  WATCHED_STATES,
  WATCH_TARGET_KINDS,
  type WatchTarget,
  type WatchedState,
  episodesOf,
  episodesWatched,
  primaryVersion,
  seasonsOf,
  seasonsWatched,
  watchedStateOf,
} from '@raven/core'
import { MARK_TONES, type MarkTone, WATCHED_TONES, WATCHED_VALUES } from '@raven/ui/itemStatus'

import { VEGA_COPY } from '@/copy'
import { percentIn } from '@/item/underWay'

const { marks: MARKS } = VEGA_COPY

export const STATUS_CELL_KINDS = {
  rating: 'rating',
  watched: 'watched',
  binging: 'binging',
  favourite: 'favourite',
} as const

export type StatusCellKind = (typeof STATUS_CELL_KINDS)[keyof typeof STATUS_CELL_KINDS]

// Which favourite Select sets: a show's or a season's own, or a film's or an episode's file's.
export const FAVOURITE_TARGETS = { item: 'item', media: 'media' } as const

type FavouriteTarget = (typeof FAVOURITE_TARGETS)[keyof typeof FAVOURITE_TARGETS]

type CellBase = {
  // The caption under the value, drawn in capitals.
  caption: string
  // What the cell says aloud: where the mark stands, and what Select does.
  said: string
}

// One of the viewer's marks in the status panel, with what its cell draws and what Select sends.
export type StatusCells = {
  [STATUS_CELL_KINDS.rating]: CellBase & {
    kind: typeof STATUS_CELL_KINDS.rating
    // From 0 to 100; null with none yet, which reads "Rate".
    rating: number | null
  }
  [STATUS_CELL_KINDS.watched]: CellBase & {
    kind: typeof STATUS_CELL_KINDS.watched
    tone: MarkTone
    // "None", "Some", "All", "No", "Yes", or "45%" for a video in progress.
    word: string
    // How far a video in progress got, a whole percentage; null for anything else, which shows the check.
    percent: number | null
    // What Select marks the title: watched, or unwatched once all of it is.
    shouldMark: boolean
    // What Select marks: every file under a show or a season, or the one file a film's or an episode's page plays.
    target: WatchTarget
  }
  [STATUS_CELL_KINDS.binging]: CellBase & {
    kind: typeof STATUS_CELL_KINDS.binging
    tone: MarkTone
    word: string
    // What Select sets; null when the account's four shows are taken, so Select does nothing.
    shouldSet: boolean | null
  }
  [STATUS_CELL_KINDS.favourite]: CellBase & {
    kind: typeof STATUS_CELL_KINDS.favourite
    tone: MarkTone
    target: { kind: FavouriteTarget; id: number }
    shouldSet: boolean
  }
}

export type StatusCell = StatusCells[StatusCellKind]

const ratingCellOf = (item: ItemDetails): StatusCell => {
  const rating = item.userRating
  return {
    kind: STATUS_CELL_KINDS.rating,
    caption: MARKS.yourRating,
    rating,
    said:
      rating === null
        ? MARKS.said({ value: MARKS.notRatedSaid, select: MARKS.selectToRate })
        : MARKS.said({ value: MARKS.ratingSaid(rating), select: MARKS.selectToChangeRating }),
  }
}

type WatchedWords = Record<WatchedState, string>

type WatchedCellProps = {
  state: WatchedState
  words: WatchedWords
  // A video in progress, a whole percentage; null for a group, and for a video not started or watched.
  percent: number | null
  target: WatchTarget
  select: { watch: string; unwatch: string }
}

const watchedCellOf = ({ state, words, percent, target, select }: WatchedCellProps): StatusCell => {
  const word = percent === null ? words[state] : MARKS.percent(percent)
  const shouldMark = state !== WATCHED_STATES.watched
  return {
    kind: STATUS_CELL_KINDS.watched,
    caption: MARKS.watched,
    tone: percent === null ? WATCHED_TONES[state] : MARK_TONES.partial,
    word,
    percent,
    shouldMark,
    target,
    said: MARKS.said({
      value: MARKS.watchedSaid(word),
      select: shouldMark ? select.watch : select.unwatch,
    }),
  }
}

const GROUP_SELECT = { watch: MARKS.selectToWatchAll, unwatch: MARKS.selectToUnwatchAll } as const

const SINGLE_SELECT = { watch: MARKS.selectToWatch, unwatch: MARKS.selectToUnwatch } as const

// Every file under a title, in every library the viewer sees.
const itemTargetOf = (item: ItemDetails): WatchTarget => ({
  kind: WATCH_TARGET_KINDS.item,
  id: item.id,
  libraryId: null,
})

// A show's or a season's Watched: none, some or all of its episodes on disk.
const groupWatchedOf = (item: ItemDetails): StatusCell =>
  watchedCellOf({
    state: watchedStateOf(
      item.type === ITEM_TYPES.show
        ? seasonsWatched(seasonsOf(item))
        : episodesWatched(episodesOf(item)),
    ),
    words: WATCHED_VALUES.group,
    percent: null,
    target: itemTargetOf(item),
    select: GROUP_SELECT,
  })

/**
 * A film's or an episode's Watched: no, yes, or how far through it playback stopped. Select marks
 * the file its page plays, as every Raven does; a title with no file has only itself to mark.
 */
const singleWatchedOf = (item: ItemDetails): StatusCell => {
  const media = primaryVersion(item.versions)
  return watchedCellOf({
    state: (media?.watched ?? false) ? WATCHED_STATES.watched : WATCHED_STATES.unwatched,
    words: WATCHED_VALUES.single,
    percent: percentIn(media),
    target:
      media === undefined ? itemTargetOf(item) : { kind: WATCH_TARGET_KINDS.media, id: media.id },
    select: SINGLE_SELECT,
  })
}

const WATCHED_CELLS = {
  [ITEM_TYPES.show]: groupWatchedOf,
  [ITEM_TYPES.season]: groupWatchedOf,
  [ITEM_TYPES.movie]: singleWatchedOf,
  [ITEM_TYPES.episode]: singleWatchedOf,
} as const satisfies Record<ItemType, (item: ItemDetails) => StatusCell>

type StatusCellsOfProps = {
  item: ItemDetails
  // The account's binge shows; undefined until the server answers, which leaves Binging out.
  binge: BingeState | undefined
}

// A show's Binging, as every Raven offers it for a show alone; none for anything else.
const bingingCellsOf = ({ item, binge }: StatusCellsOfProps): StatusCell[] => {
  if (item.type !== ITEM_TYPES.show || binge === undefined) return []
  const isOn = binge.ids.includes(item.id)
  const isFull = !isOn && binge.ids.length >= BINGE_LIMIT
  const word = isOn ? MARKS.on : MARKS.off
  const select = isOn ? MARKS.selectToStopBinging : MARKS.selectToBinge
  return [
    {
      kind: STATUS_CELL_KINDS.binging,
      caption: MARKS.binging,
      tone: isOn ? MARK_TONES.on : MARK_TONES.off,
      word,
      shouldSet: isFull ? null : !isOn,
      said: MARKS.said({
        value: MARKS.bingingSaid(word),
        select: isFull ? MARKS.bingeLimit : select,
      }),
    },
  ]
}

type Favourite = { isOn: boolean; target: { kind: FavouriteTarget; id: number } }

/**
 * Whose favourite the title's is: a show's or a season's own, where the server says it can be
 * one, else the file's that Play starts, as a film or an episode keeps it; null with neither.
 */
const favouriteOf = (item: ItemDetails): Favourite | null => {
  if (item.favourite !== null) {
    return { isOn: item.favourite, target: { kind: FAVOURITE_TARGETS.item, id: item.id } }
  }
  const media = primaryVersion(item.versions)
  return media === undefined
    ? null
    : { isOn: media.favourite, target: { kind: FAVOURITE_TARGETS.media, id: media.id } }
}

const favouriteCellsOf = (item: ItemDetails): StatusCell[] => {
  const favourite = favouriteOf(item)
  if (favourite === null) return []
  const { isOn, target } = favourite
  return [
    {
      kind: STATUS_CELL_KINDS.favourite,
      caption: MARKS.favourite,
      tone: isOn ? MARK_TONES.on : MARK_TONES.off,
      target,
      shouldSet: !isOn,
      said: MARKS.said({
        value: MARKS.favouriteSaid(isOn ? MARKS.yes : MARKS.no),
        select: isOn ? MARKS.selectToUnfavourite : MARKS.selectToFavourite,
      }),
    },
  ]
}

/**
 * The status panel's cells, in order: Your rating, Watched, Binging for a show, and Favourite
 * where the title can be one.
 */
export const statusCellsOf = ({ item, binge }: StatusCellsOfProps): StatusCell[] => [
  ratingCellOf(item),
  WATCHED_CELLS[item.type](item),
  ...bingingCellsOf({ item, binge }),
  ...favouriteCellsOf(item),
]
