import { describe, expect, it } from 'bun:test'
import { ALBUM_COVER_KINDS, type AlbumCoverOption } from '@raven/core'

import { ALBUM_COPY } from '@/copy/screens'
import { coverChoicesOf } from '@/coverChoices'

const FOLDER: AlbumCoverOption = {
  key: 'a',
  kind: ALBUM_COVER_KINDS.folder,
  width: 600,
  height: 600,
  isClean: true,
}

const OTHER: AlbumCoverOption = {
  key: 'b',
  kind: ALBUM_COVER_KINDS.otherRelease,
  width: null,
  height: null,
  isClean: false,
}

describe('coverChoicesOf', () => {
  it('marks the cover picked by hand, and names each option by its place', () => {
    expect(coverChoicesOf({ options: [FOLDER, OTHER], current: 'b', isChosen: true })).toEqual({
      isBestWorn: false,
      choices: [
        {
          option: FOLDER,
          isWorn: false,
          label: ALBUM_COPY.coverOption({ option: FOLDER, position: 1 }),
        },
        {
          option: OTHER,
          isWorn: true,
          label: ALBUM_COPY.coverOption({ option: OTHER, position: 2 }),
        },
      ],
    })
  })

  it('wears the best automatic cover while nobody picked one', () => {
    const { isBestWorn, choices } = coverChoicesOf({
      options: [FOLDER],
      current: 'a',
      isChosen: false,
    })
    expect(isBestWorn).toBe(true)
    expect(choices.map(({ isWorn }) => isWorn)).toEqual([true])
  })

  it('offers only the best automatic cover when none was found', () => {
    expect(coverChoicesOf({ options: [], current: null, isChosen: false })).toEqual({
      isBestWorn: true,
      choices: [],
    })
  })
})
