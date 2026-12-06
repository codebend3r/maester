import { describe, expect, it } from 'bun:test'
import { THEME_TONES, isThemeId, themeOf } from '@/themes'

describe('isThemeId', () => {
  it('knows its ids and nothing else', () => {
    expect(isThemeId('patina')).toBe(true)
    expect(isThemeId('sepia')).toBe(false)
    expect(isThemeId(null)).toBe(false)
  })
})

describe('themeOf', () => {
  it('finds a theme by its id', () => {
    expect(themeOf('mint').name).toBe('Mint')
  })

  it('has Banana, a light theme as Wren has', () => {
    expect(themeOf('banana')).toMatchObject({ name: 'Banana', tone: THEME_TONES.light })
  })
})
