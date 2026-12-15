import {
  type MediaItem,
  WATCHED_STATES,
  type WatchedState,
  progressOf,
  underWayPercentOf,
} from '@raven/core'
import { MARK_TONES, WATCHED_TONES, WATCHED_VALUES } from '@raven/ui/headless'

import { type CheckState, ITEM_MARKS, type ItemMark } from '@/layouts/itemKit'
import type { BingeToggle } from '@/queries/useBinge'
import type { ItemMarks, VideoMarks } from '@/queries/useMarks'
import { ITEM_COPY } from '@/screens/copy'
import { APP_ICONS } from '@/theme/icons'

/**
 * The viewer's own marks on an item's page, as the cells of its status panel after the rating's:
 * Watched, a show's Binging, then Favourite. Each is a plain `ItemMark` the layouts draw their
 * own way, called aloud by what pressing it does.
 */

// A Watched mark reads as ticked for all of it, half ticked for some, as the web's does.
const WATCHED_CHECKS = {
  [WATCHED_STATES.unwatched]: false,
  [WATCHED_STATES.partly]: 'mixed',
  [WATCHED_STATES.watched]: true,
} as const satisfies Record<WatchedState, CheckState>

// What a Watched mark says aloud: what pressing it marks, and that it all is once it is.
type WatchedWords = { mark: string; marked: string }

type WatchedMarkOfProps = {
  state: WatchedState
  onToggle: () => void
  // The words for what the mark covers: a video, a whole season, a whole show.
  words: WatchedWords
  // The word beside the check for each state: None, Some and All, or No and Yes.
  values: Record<WatchedState, string>
}

const watchedMarkOf = ({ state, onToggle, words, values }: WatchedMarkOfProps): ItemMark => ({
  kind: ITEM_MARKS.watched,
  caption: ITEM_COPY.watched,
  label: state === WATCHED_STATES.watched ? words.marked : words.mark,
  icon: APP_ICONS.check,
  word: values[state],
  tone: WATCHED_TONES[state],
  progress: null,
  isOn: WATCHED_CHECKS[state],
  isDisabled: false,
  onPress: onToggle,
})

type FavouriteMarkOfProps = NonNullable<ItemMarks['favourite']>

// Favourite: the heart alone, bright while the title is one.
const favouriteMarkOf = ({ isOn, onToggle }: FavouriteMarkOfProps): ItemMark => ({
  kind: ITEM_MARKS.favourite,
  caption: ITEM_COPY.favourite,
  label: ITEM_COPY.favourite,
  icon: APP_ICONS.heart,
  word: null,
  tone: isOn ? MARK_TONES.on : MARK_TONES.off,
  progress: null,
  isOn,
  isDisabled: false,
  onPress: () => onToggle(!isOn),
})

// Binge's label: what pressing it does, that it is on, or, while the list is full, why it cannot be.
type BingeLabelOfProps = Omit<BingeToggle, 'toggle'>

const bingeLabelOf = ({ isBinging, isFull }: BingeLabelOfProps): string => {
  if (isBinging) return ITEM_COPY.binging
  if (isFull) return `${ITEM_COPY.markBinging}. ${ITEM_COPY.bingeLimit}`
  return ITEM_COPY.markBinging
}

/**
 * Binging, a show's only: its popcorn beside On or Off, on the account's binge list, which holds
 * `BINGE_LIMIT` shows. While the list is full of others it is drawn faint and its press does
 * nothing, as the web's does.
 */
const bingeMarkOf = ({ isBinging, isFull, toggle }: BingeToggle): ItemMark => ({
  kind: ITEM_MARKS.binge,
  caption: ITEM_COPY.binging,
  label: bingeLabelOf({ isBinging, isFull }),
  icon: APP_ICONS.popcorn,
  word: isBinging ? ITEM_COPY.on : ITEM_COPY.off,
  tone: isBinging ? MARK_TONES.on : MARK_TONES.off,
  progress: null,
  isOn: isBinging,
  isDisabled: isFull,
  onPress: toggle,
})

type VideoMarksOfProps = { marks: VideoMarks; media: MediaItem }

/**
 * A movie's or an episode's marks: Watched, saying No or Yes, or how far through it is while it
 * is in progress, as a small ring beside the percentage and read out as part way, then Favourite.
 */
export const videoMarksOf = ({ marks, media }: VideoMarksOfProps): ItemMark[] => {
  const watched = watchedMarkOf({
    ...marks.watched,
    words: ITEM_COPY.videoWatched,
    values: WATCHED_VALUES.single,
  })
  const percent = underWayPercentOf(media)
  return [
    percent > 0
      ? {
          ...watched,
          word: ITEM_COPY.watchedShare(percent),
          tone: MARK_TONES.partial,
          progress: progressOf(media),
          isOn: 'mixed',
        }
      : watched,
    favouriteMarkOf(marks.favourite),
  ]
}

type GroupMarksOfProps = {
  marks: ItemMarks
  // What the Watched mark says it covers: the whole show, or the whole season.
  words: WatchedWords
}

/**
 * A show's or a season's marks: Watched over every episode under it, saying None, Some or All,
 * for a show Binging, then Favourite where the server says it can be one.
 */
export const groupMarksOf = ({ marks, words }: GroupMarksOfProps): ItemMark[] => [
  watchedMarkOf({ ...marks.watched, words, values: WATCHED_VALUES.group }),
  ...(marks.binge === null ? [] : [bingeMarkOf(marks.binge)]),
  ...(marks.favourite === null ? [] : [favouriteMarkOf(marks.favourite)]),
]
