import { describe, expect, it } from 'bun:test'
import { THEME_TONES } from '@raven/core'
import {
  DEFAULT_THEME_CHOICE,
  THEME_MODES,
  themeChoiceOf,
  themeFor,
  withThemePicked,
} from '@/lib/themeChoice'

const matching = { ...DEFAULT_THEME_CHOICE, mode: THEME_MODES.system }

describe('themeChoiceOf', () => {
  it('is the one default theme when nothing was kept', () => {
    expect(themeChoiceOf({ mode: null, theme: null, lightTheme: null, darkTheme: null })).toEqual(
      DEFAULT_THEME_CHOICE,
    )
  })

  it('reads what an older Raven kept, the one theme alone', () => {
    expect(
      themeChoiceOf({ mode: null, theme: 'oxblood', lightTheme: null, darkTheme: null }),
    ).toEqual({ ...DEFAULT_THEME_CHOICE, theme: 'oxblood' })
  })

  it('guards each part on its own', () => {
    expect(
      themeChoiceOf({ mode: 'system', theme: 'sepia', lightTheme: 'mint', darkTheme: 'dusk' }),
    ).toEqual({ ...matching, lightTheme: 'mint' })
  })
})

describe('themeFor', () => {
  it('is the one theme whatever the device says', () => {
    const choice = { ...DEFAULT_THEME_CHOICE, theme: 'bronze' } as const
    expect(themeFor({ choice, tone: THEME_TONES.light })).toBe('bronze')
    expect(themeFor({ choice, tone: THEME_TONES.dark })).toBe('bronze')
  })

  it("is the scheme's own theme while matching the device", () => {
    expect(themeFor({ choice: matching, tone: THEME_TONES.light })).toBe('patina')
    expect(themeFor({ choice: matching, tone: THEME_TONES.dark })).toBe('verdigris')
  })
})

describe('withThemePicked', () => {
  it('sets the one theme and leaves the slots', () => {
    expect(
      withThemePicked({ choice: DEFAULT_THEME_CHOICE, tone: THEME_TONES.light, theme: 'mint' }),
    ).toEqual({ ...DEFAULT_THEME_CHOICE, theme: 'mint' })
  })

  it("sets the slot's theme while matching the device", () => {
    expect(
      withThemePicked({ choice: matching, tone: THEME_TONES.dark, theme: 'nocturne' }),
    ).toEqual({ ...matching, darkTheme: 'nocturne' })
  })
})
