import { describe, expect, it } from 'bun:test'

import {
  TITLE_SIZES,
  isBackdropDrawn,
  loopPagesOf,
  nextTurn,
  slideOfPage,
  titleSizeOf,
} from '@/layouts/heroKit'

describe('nextTurn', () => {
  it('goes round past the last and remembers where it came from', () => {
    expect(nextTurn({ at: 1, count: 5 })).toEqual({ at: 2, from: 1 })
    expect(nextTurn({ at: 4, count: 5 })).toEqual({ at: 0, from: 4 })
  })
})

describe('isBackdropDrawn', () => {
  it('draws the backdrop up, the one fading out and the next', () => {
    const turn = { at: 2, from: 1 }
    expect([0, 1, 2, 3, 4].map((index) => isBackdropDrawn({ index, turn, count: 5 }))).toEqual([
      false,
      true,
      true,
      true,
      false,
    ])
  })
})

describe('titleSizeOf', () => {
  it('sets a long title or a long word a size down, and a longer title down again', () => {
    expect(titleSizeOf('Dune')).toBe(TITLE_SIZES.display)
    expect(titleSizeOf('Interstellar')).toBe(TITLE_SIZES.long)
    expect(titleSizeOf('The Lord of the Rings: The Return of the King')).toBe(TITLE_SIZES.longest)
  })
})

describe('the touch carousel loop', () => {
  const slides = [{ key: 'a' }, { key: 'b' }, { key: 'c' }]

  it('puts a copy of the last before the first and of the first after the last', () => {
    expect(loopPagesOf({ slides }).map(({ key }) => key)).toEqual([
      'before:c',
      'own:a',
      'own:b',
      'own:c',
      'after:a',
    ])
  })

  it('leaves a lone slide without copies', () => {
    expect(loopPagesOf({ slides: [{ key: 'a' }] }).map(({ key }) => key)).toEqual(['own:a'])
  })

  it('reads either copy as the slide round the corner', () => {
    expect([0, 1, 2, 3, 4].map((page) => slideOfPage({ page, count: 3 }))).toEqual([2, 0, 1, 2, 0])
  })
})
