import {
  type JumpScale,
  type JumpStrip,
  type MediaItem,
  listingPageOf,
  listingPageOffset,
  mediaEntryKey,
  stripScaleOf,
} from '@raven/core'

import { slotKeyOf, slotOfKey } from '@/queries/libraryGrid'

type PagesShownOfProps = {
  // The keys of the cards on or near the screen; null before the grid has said, when it shows its top.
  keys: readonly string[] | null
  // How many entries the listing holds; null while that is not known.
  total: number | null
}

/**
 * The pages of a library's listing that hold the cards on or near the screen, each once, in
 * order: the first alone until the grid says what it shows, and none past the listing's end.
 */
export const pagesShownOf = ({ keys, total }: PagesShownOfProps): number[] => {
  const places = keys === null ? [0] : keys.flatMap((key) => slotOfKey(key) ?? [])
  const pages = [...new Set(places.map(listingPageOf))].toSorted((a, b) => a - b)
  return total === null ? pages : pages.filter((page) => listingPageOffset(page) < total)
}

type IndexScaleOfProps = {
  strip: JumpStrip
  // How many entries the paged run holds.
  total: number
  // A TV library's files no show was found for, which its index's places count after its shows.
  unmatched: readonly MediaItem[]
}

/**
 * The jump strip a listing's index answers, as the grid's strip reads it: a place in the paged
 * run below `total` jumps to its cell, and past it to the file no show was found for there.
 */
export const indexScaleOf = ({ strip, total, unmatched }: IndexScaleOfProps): JumpScale =>
  stripScaleOf({
    strip,
    cardAt: (at) => {
      if (at < total) return slotKeyOf(at)
      const file = unmatched[at - total]
      return file === undefined ? null : mediaEntryKey(file)
    },
  })
