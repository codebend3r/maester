import { STUDIO_LETTER_WIDTH, type StudioLogoBox, studioWordSize } from '@raven/core'

import { LINE_RATIO } from '@/layouts/textHeights'

// A box shorter than this holds a name on one line; a taller one, on two.
const TWO_LINES_FROM = 36

// How far a long name shrinks to stay in its box before it is cut short.
export const SMALLEST_NAME = 0.6

type NameLookOfProps = { name: string; box: StudioLogoBox }

type NameLook = { fontSize: number; lines: number }

/**
 * How a studio's name fills the box its logo would: as large as its lines leave it, smaller for a
 * long name, and always small enough that its longest word fits on one line, so none is broken.
 */
export const nameLookOf = ({ name, box }: NameLookOfProps): NameLook => {
  const lines = box.height >= TWO_LINES_FROM ? 2 : 1
  const byHeight = box.height / (lines * LINE_RATIO)
  const byWord = studioWordSize({ name, width: box.width })
  const byLength = (lines * box.width) / (name.length * STUDIO_LETTER_WIDTH)
  return {
    fontSize: Math.min(byHeight, byWord, Math.max(byLength, byHeight * SMALLEST_NAME)),
    lines,
  }
}
