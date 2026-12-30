import { MEDIA_SORTS, RATING_SOURCES, jumpScale } from '@raven/core'
import { describe, expect, it } from 'bun:test'

import { cardPlacesOf, markOfCard, markStartsOf } from '@/layouts/jumpRail'
import { ASHFALL_GATE, BUSBOYS, NIGHT_TRAIN } from '@/test/libraryServer'

const FILES = [ASHFALL_GATE, BUSBOYS, NIGHT_TRAIN]
const KEYS = FILES.map(({ id }) => `media:${id}`)

const letters = () => {
  const scale = jumpScale({
    sort: MEDIA_SORTS.title,
    files: FILES,
    source: RATING_SOURCES.tmdb,
  })
  if (scale === null) throw new Error('No scale')
  return scale
}

const sectionOf = (keys: readonly string[]) => ({ cards: keys.map((key) => ({ key })) })

type LabelAtProps = { card: string | null; keys?: readonly string[] }

const labelAt = ({ card, keys = KEYS }: LabelAtProps): string | undefined => {
  const jump = letters()
  const places = cardPlacesOf({ sections: [sectionOf(keys)] })
  const key = markOfCard({ jump, places, starts: markStartsOf({ jump, places }), card })
  return jump.marks.find((mark) => mark.key === key)?.label
}

describe('cardPlacesOf', () => {
  it('counts the cards on through every section', () => {
    const places = cardPlacesOf({ sections: [sectionOf(['a', 'b']), sectionOf(['c'])] })
    expect([...places]).toEqual([
      ['a', 0],
      ['b', 1],
      ['c', 2],
    ])
  })
})

describe('markOfCard', () => {
  it('is the mark that names the card', () => {
    expect(labelAt({ card: `media:${NIGHT_TRAIN.id}` })).toBe('N')
  })

  it('is the last mark to start at or before a card no mark names', () => {
    const [ashfall = '', busboys = '', night = ''] = KEYS
    expect(labelAt({ card: 'slot:2', keys: [ashfall, busboys, 'slot:2', night] })).toBe('B')
  })

  it("is the grid's first mark before the remote has been on a card", () => {
    expect(labelAt({ card: null })).toBe('A')
  })
})
