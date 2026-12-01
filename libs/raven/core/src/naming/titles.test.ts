import { describe, expect, it } from 'bun:test'

import { foldTitle, sortTitle } from '@/naming/titles'

describe('foldTitle', () => {
  it('reads a number spelt out as its digits', () => {
    expect(foldTitle('The Fantastic Four: First Steps')).toBe(foldTitle('Fantastic 4 First Steps'))
    expect(foldTitle("Ocean's Eleven")).toBe('oceans 11')
    expect(foldTitle('Se7en')).toBe('se7en')
  })

  it('drops an apostrophe rather than splitting the word at it', () => {
    expect(foldTitle("The King's Man")).toBe(foldTitle('The Kings Man'))
    expect(foldTitle('The World’s End')).toBe('worlds end')
  })

  it('folds case, accents, punctuation, ampersands and a leading article', () => {
    expect(foldTitle('The Lord of the Rings: The Return of the King')).toBe(
      'lord of the rings the return of the king',
    )
    expect(foldTitle('Amélie')).toBe('amelie')
    expect(foldTitle('Fast & Furious')).toBe(foldTitle('Fast and Furious'))
    expect(foldTitle('A Quiet Place')).toBe('quiet place')
    expect(foldTitle('WALL·E')).toBe('wall e')
  })
})

describe('sortTitle', () => {
  it('drops a leading article', () => {
    expect(sortTitle('The Matrix')).toBe('Matrix')
    expect(sortTitle('An American Werewolf in London')).toBe('American Werewolf in London')
    expect(sortTitle('Annie Hall')).toBe('Annie Hall')
  })

  it('ignores the quotes and punctuation a title opens with', () => {
    expect(sortTitle('“Wuthering Heights”')).toBe('Wuthering Heights”')
    expect(sortTitle('"The Matrix"')).toBe('Matrix"')
    expect(sortTitle('(500) Days of Summer')).toBe('500) Days of Summer')
    expect(sortTitle('...And Justice for All')).toBe('And Justice for All')
    expect(sortTitle('¡Three Amigos!')).toBe('Three Amigos!')
  })
})
