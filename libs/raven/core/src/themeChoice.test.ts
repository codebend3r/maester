import { describe, expect, it } from 'bun:test'
import {
  DEFAULT_THEME_CHOICE,
  THEME_MODES,
  isMatchingDevice,
  themeChoiceIn,
  themeChoiceModel,
  themeChoiceOf,
  themeFor,
  themeLabelOf,
  withThemePicked,
} from '@/themeChoice'
import { THEME_TONES } from '@/themes'

const matching = { ...DEFAULT_THEME_CHOICE, themeMode: THEME_MODES.system }

const NOTHING_KEPT = { themeMode: null, theme: null, lightTheme: null, darkTheme: null } as const

describe('themeChoiceOf', () => {
  it('is the one default theme when nothing was kept', () => {
    expect(themeChoiceOf(NOTHING_KEPT)).toEqual(DEFAULT_THEME_CHOICE)
  })

  it('is the default when what was kept is no record at all', () => {
    expect(themeChoiceOf(undefined)).toEqual(DEFAULT_THEME_CHOICE)
    expect(themeChoiceOf('verdigris')).toEqual(DEFAULT_THEME_CHOICE)
  })

  it('reads what an older Raven kept, the one theme alone', () => {
    expect(themeChoiceOf({ ...NOTHING_KEPT, theme: 'oxblood' })).toEqual({
      ...DEFAULT_THEME_CHOICE,
      theme: 'oxblood',
    })
  })

  it('guards each part on its own', () => {
    expect(
      themeChoiceOf({ themeMode: 'system', theme: 'sepia', lightTheme: 'mint', darkTheme: 7 }),
    ).toEqual({ ...matching, lightTheme: 'mint' })
  })

  it("keeps Banana as either scheme's theme", () => {
    expect(themeChoiceOf({ ...NOTHING_KEPT, lightTheme: 'banana', darkTheme: 'banana' })).toEqual({
      ...DEFAULT_THEME_CHOICE,
      lightTheme: 'banana',
      darkTheme: 'banana',
    })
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
    ).toEqual({ theme: 'mint' })
  })

  it("sets the slot's theme while matching the device", () => {
    expect(
      withThemePicked({ choice: matching, tone: THEME_TONES.dark, theme: 'nocturne' }),
    ).toEqual({ darkTheme: 'nocturne' })
  })
})

describe('isMatchingDevice', () => {
  it('is whether the choice wears a theme for each of the device schemes', () => {
    expect(isMatchingDevice(matching)).toBe(true)
    expect(isMatchingDevice(DEFAULT_THEME_CHOICE)).toBe(false)
  })
})

describe('themeChoiceIn', () => {
  it('leaves out whatever else a store keeps beside the choice', () => {
    const prefs = { ...matching, gridSize: 'large' }
    expect(themeChoiceIn(prefs)).toEqual(matching)
  })
})

const LABELS = {
  theme: 'Theme',
  themeFor: { [THEME_TONES.light]: 'Theme when light', [THEME_TONES.dark]: 'Theme when dark' },
} as const

describe('themeLabelOf', () => {
  it("names the slot's theme while matching the device", () => {
    expect(themeLabelOf({ choice: matching, tone: THEME_TONES.light, labels: LABELS })).toBe(
      LABELS.themeFor[THEME_TONES.light],
    )
  })

  it('names the one theme whatever the slot', () => {
    expect(
      themeLabelOf({ choice: DEFAULT_THEME_CHOICE, tone: THEME_TONES.dark, labels: LABELS }),
    ).toBe(LABELS.theme)
  })
})

describe('themeChoiceModel', () => {
  const COLOURS = ['red', 'blue'] as const
  const isColour = (value: unknown): value is (typeof COLOURS)[number] =>
    COLOURS.some((colour) => colour === value)
  const model = themeChoiceModel({
    isId: isColour,
    defaults: { themeMode: THEME_MODES.system, theme: 'red', lightTheme: 'red', darkTheme: 'blue' },
  })

  it("guards each part with the app's own ids", () => {
    expect(model.themeChoiceOf({ themeMode: 'single', theme: 'blue', lightTheme: 'mint' })).toEqual(
      { themeMode: THEME_MODES.single, theme: 'blue', lightTheme: 'red', darkTheme: 'blue' },
    )
  })

  it('wears and picks by the same rules as Raven', () => {
    const choice = model.themeChoiceOf(undefined)
    expect(model.themeFor({ choice, tone: THEME_TONES.dark })).toBe('blue')
    expect(model.withThemePicked({ choice, tone: THEME_TONES.light, theme: 'blue' })).toEqual({
      lightTheme: 'blue',
    })
  })
})
