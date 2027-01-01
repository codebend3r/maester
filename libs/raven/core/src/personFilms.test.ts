import { describe, expect, it } from 'bun:test'
import { filmRowsOf, filmTabsOf, filmsOpenOn } from '@/personFilms'
import { FILMOGRAPHY_DEPARTMENTS } from '@/contract'
import { BEN } from '@/test/filmography'

const { acting, directing, producing } = FILMOGRAPHY_DEPARTMENTS

describe('the films by kind of work', () => {
  it('counts each kind they have, in the one order', () => {
    expect(filmTabsOf(BEN).map(({ name, films }) => [name, films.length])).toEqual([
      ['Acting', 2],
      ['Directing', 3],
      ['Writing', 1],
    ])
  })

  it('opens on the work their name was pressed for, else on what they did most', () => {
    expect(filmsOpenOn({ tabs: filmTabsOf(BEN), asked: acting })).toBe(acting)
    expect(filmsOpenOn({ tabs: filmTabsOf(BEN), asked: producing })).toBe(directing)
    expect(filmsOpenOn({ tabs: filmTabsOf(BEN), asked: null })).toBe(directing)
    expect(filmsOpenOn({ tabs: [], asked: acting })).toBeNull()
  })
})

describe('filmRowsOf', () => {
  it('cuts films into rows, the last as long as what is left', () => {
    expect(filmRowsOf({ films: ['a', 'b', 'c'], columns: 2 })).toEqual([['a', 'b'], ['c']])
    expect(filmRowsOf({ films: [], columns: 2 })).toEqual([])
  })
})
