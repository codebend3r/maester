import type { JumpStrip } from '@/contract'
import type { JumpScale } from '@/jumpScale'
import { LISTING_PAGE } from '@/mediaListQuery'

// The page of a listing that holds the entry at `at`.
export const listingPageOf = (at: number): number => Math.floor(at / LISTING_PAGE.size)

// How many entries of a listing come before its page `page`.
export const listingPageOffset = (page: number): number => page * LISTING_PAGE.size

// Every page a listing of `total` entries is read in, by number.
export const listingPagesOf = (total: number): number[] =>
  Array.from({ length: Math.ceil(total / LISTING_PAGE.size) }, (_, page) => page)

type ListingSlotsOfProps<Entry, Waiting> = {
  total: number
  // The pages read, by their number.
  pages: ReadonlyMap<number, readonly Entry[]>
  // What stands in the place `at` while its page is not read.
  waiting: (at: number) => Waiting
}

// A place for every entry of a listing of `total`: the entry where its page is read, `waiting`'s stand-in where not.
export const listingSlotsOf = <Entry, Waiting>({
  total,
  pages,
  waiting,
}: ListingSlotsOfProps<Entry, Waiting>): (Entry | Waiting)[] =>
  Array.from(
    { length: total },
    (_, at) =>
      pages.get(listingPageOf(at))?.[at - listingPageOffset(listingPageOf(at))] ?? waiting(at),
  )

type StripScaleOfProps = {
  strip: JumpStrip
  // The key of the card in the place `at` of the listing, read or not; null for a place it does not draw.
  cardAt: (at: number) => string | null
}

/**
 * The jump strip a listing's index answers, as a client's strip reads it:
 * each mark jumping to the card in the place it names, read or not, and a
 * mark with no place, or a place no card is drawn in, pressing to nothing.
 */
export const stripScaleOf = ({ strip, cardAt }: StripScaleOfProps): JumpScale => ({
  field: strip.field,
  unit: strip.unit,
  marks: strip.marks.map(({ key, label, name }) => ({ key, label, name })),
  entries: new Map(
    strip.marks.flatMap((mark): [string, ReadonlySet<string>][] => {
      const card = mark.at === null ? null : cardAt(mark.at)
      return card === null ? [] : [[mark.key, new Set([card])]]
    }),
  ),
})
