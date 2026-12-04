import { describe, expect, it } from 'vitest'
import { foldForSearch, searchWordsOf } from '@/search/searchWords'

describe('search words', () => {
  it('folds accents, case, apostrophes and punctuation away', () => {
    expect(foldForSearch('Pokémon: Spider-Man')).toBe('pokemon spider man')
    expect(foldForSearch("Don't Make Me Go")).toBe('dont make me go')
    expect(foldForSearch('Amélie ’n’ Björk')).toBe('amelie n bjork')
    expect(foldForSearch('  2001:  A Space Odyssey ')).toBe('2001 a space odyssey')
  })

  it('splits a search into its distinct folded words', () => {
    expect(searchWordsOf('odyssey  SPACE odyssey')).toEqual(['odyssey', 'space'])
    expect(searchWordsOf('spider-man')).toEqual(['spider', 'man'])
    expect(searchWordsOf('  ')).toEqual([])
    expect(searchWordsOf('!!')).toEqual([])
  })
})
