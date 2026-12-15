import { describe, expect, it } from 'bun:test'
import { NOW_PLAYING_SHARED_COPY } from '@/copy/musicCopy'
import { PIN_PAD_SHARED_COPY, RATING_PANEL_SHARED_COPY } from '@/copy/libraryCopy'

describe('the shared library copy', () => {
  it('counts the digits entered on the PIN pad', () => {
    expect(PIN_PAD_SHARED_COPY.entered(1)).toBe('1 digit entered')
    expect(PIN_PAD_SHARED_COPY.entered(3)).toBe('3 digits entered')
  })

  it('reads a score out with its scale and meaning', () => {
    expect(
      RATING_PANEL_SHARED_COPY.itemLabel({
        site: 'Metacritic',
        score: '72',
        spoken: ' out of 100',
        meaning: 'Weighted critic score',
      }),
    ).toBe('Metacritic: 72 out of 100. Weighted critic score.')
  })

  it("numbers a book's chapter", () => {
    expect(NOW_PLAYING_SHARED_COPY.chapter(4)).toBe('Chapter 4')
  })
})
