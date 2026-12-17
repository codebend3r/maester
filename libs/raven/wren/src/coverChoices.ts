import type { AlbumCoverOption, AlbumCoverOptions } from '@raven/core'

import { ALBUM_COPY } from '@/copy/screens'

// One cover an owner's picker offers: the option, whether the album wears it, and what it is called aloud.
type CoverChoice = { option: AlbumCoverOption; isWorn: boolean; label: string }

type CoverChoices = {
  // Whether the album wears the best automatic cover, as nobody picked one by hand.
  isBestWorn: boolean
  choices: readonly CoverChoice[]
}

type CoverChoicesOfProps = Pick<AlbumCoverOptions, 'options' | 'current' | 'isChosen'>

/**
 * What every Wren's cover picker draws from the server's answer: the best automatic cover, worn
 * unless one was picked by hand, then each option in the server's order, marked when worn and
 * named aloud by where it comes from, its size and its place in the grid.
 */
export const coverChoicesOf = ({
  options,
  current,
  isChosen,
}: CoverChoicesOfProps): CoverChoices => ({
  isBestWorn: !isChosen,
  choices: options.map((option, at) => ({
    option,
    isWorn: option.key === current,
    label: ALBUM_COPY.coverOption({ option, position: at + 1 }),
  })),
})
