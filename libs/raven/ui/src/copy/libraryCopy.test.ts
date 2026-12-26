import { describe, expect, it } from 'bun:test'
import { RATING_KINDS, RATING_SOURCES } from '@raven/core'
import { NOW_PLAYING_SHARED_COPY } from '@/copy/musicCopy'
import { PIN_PAD_SHARED_COPY, RATING_PANEL_SHARED_COPY, ratingSaidOf } from '@/copy/libraryCopy'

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

  it('reads a score out in short with its source named in full, whatever its short label', () => {
    expect(RATING_PANEL_SHARED_COPY.sources.letterboxd.short).toBe('LB')
    expect(
      ratingSaidOf({
        source: RATING_SOURCES.letterboxd,
        kind: RATING_KINDS.audience,
        value: 8.2,
        votes: null,
      }),
    ).toBe('Letterboxd 4.1 out of 5')
  })

  it("numbers a book's chapter", () => {
    expect(NOW_PLAYING_SHARED_COPY.chapter(4)).toBe('Chapter 4')
  })
})
