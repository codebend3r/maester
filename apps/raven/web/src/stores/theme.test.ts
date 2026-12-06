import { afterEach, describe, expect, it } from 'bun:test'
import { readFileSync } from 'node:fs'
import { DEFAULT_THEME_CHOICE, THEME_MODES, THEME_TONES } from '@raven/core'
import { THEME_KEYS, followTheme, useTheme } from '@/stores/theme'
import { deviceAsItIs, deviceIs } from '@/test/deviceScheme'

const initial = useTheme.getInitialState()

type KeptProps = { key: string; value: string }

// Another tab keeps a part of the choice, which the browser announces to this one.
const keptElsewhere = ({ key, value }: KeptProps): void => {
  window.localStorage.setItem(key, value)
  window.dispatchEvent(new StorageEvent('storage', { key, newValue: value }))
}

afterEach(() => {
  window.localStorage.clear()
  useTheme.setState(initial, true)
  delete document.documentElement.dataset.theme
  deviceAsItIs()
})

describe('useTheme', () => {
  it('wears a picked theme at once and keeps it on this device', () => {
    useTheme.getState().pick({ theme: 'patina', tone: THEME_TONES.dark })
    expect(useTheme.getState().theme).toBe('patina')
    expect(document.documentElement.dataset.theme).toBe('patina')
    expect(window.localStorage.getItem(THEME_KEYS.theme)).toBe('patina')
  })

  it("wears the device's scheme's theme once it matches the device", () => {
    deviceIs(THEME_TONES.light)
    useTheme.getState().setMode(THEME_MODES.system)
    expect(useTheme.getState().theme).toBe('patina')
    expect(document.documentElement.dataset.theme).toBe('patina')
    expect(window.localStorage.getItem(THEME_KEYS.themeMode)).toBe(THEME_MODES.system)

    deviceIs(THEME_TONES.dark)
    useTheme.getState().setMode(THEME_MODES.system)
    expect(useTheme.getState().theme).toBe('verdigris')
  })

  it("keeps a slot's theme without wearing it while the device is in the other scheme", () => {
    deviceIs(THEME_TONES.dark)
    useTheme.getState().setMode(THEME_MODES.system)
    useTheme.getState().pick({ theme: 'mint', tone: THEME_TONES.light })
    expect(useTheme.getState().choice.lightTheme).toBe('mint')
    expect(window.localStorage.getItem(THEME_KEYS.lightTheme)).toBe('mint')
    expect(useTheme.getState().theme).toBe('verdigris')

    useTheme.getState().pick({ theme: 'oxblood', tone: THEME_TONES.dark })
    expect(useTheme.getState().theme).toBe('oxblood')
    expect(document.documentElement.dataset.theme).toBe('oxblood')
  })

  it('wears Banana while the device is light once it is the light theme', () => {
    deviceIs(THEME_TONES.light)
    useTheme.getState().setMode(THEME_MODES.system)
    useTheme.getState().pick({ theme: 'banana', tone: THEME_TONES.light })
    expect(useTheme.getState().theme).toBe('banana')
    expect(document.documentElement.dataset.theme).toBe('banana')
    expect(window.localStorage.getItem(THEME_KEYS.lightTheme)).toBe('banana')
  })

  it('goes back to the one theme, which matching the device never changed', () => {
    useTheme.getState().pick({ theme: 'bronze', tone: THEME_TONES.dark })
    useTheme.getState().setMode(THEME_MODES.system)
    useTheme.getState().pick({ theme: 'nocturne', tone: THEME_TONES.dark })
    useTheme.getState().setMode(THEME_MODES.single)
    expect(useTheme.getState().theme).toBe('bronze')
  })
})

describe('followTheme', () => {
  it('wears the saved theme, then follows one picked in another tab', () => {
    const stop = followTheme()
    expect(document.documentElement.dataset.theme).toBe('verdigris')

    keptElsewhere({ key: THEME_KEYS.theme, value: 'mint' })
    expect(useTheme.getState().theme).toBe('mint')
    expect(document.documentElement.dataset.theme).toBe('mint')

    keptElsewhere({ key: THEME_KEYS.theme, value: 'sepia' })
    expect(useTheme.getState().theme).toBe('verdigris')

    stop()
    keptElsewhere({ key: THEME_KEYS.theme, value: 'bronze' })
    expect(useTheme.getState().theme).toBe('verdigris')
  })

  it('follows another tab that starts matching the device', () => {
    deviceIs(THEME_TONES.light)
    const stop = followTheme()
    keptElsewhere({ key: THEME_KEYS.lightTheme, value: 'mint' })
    expect(useTheme.getState().theme).toBe('verdigris')

    keptElsewhere({ key: THEME_KEYS.themeMode, value: THEME_MODES.system })
    expect(useTheme.getState().theme).toBe('mint')
    expect(document.documentElement.dataset.theme).toBe('mint')
    stop()
  })

  it('leaves other keys alone', () => {
    const stop = followTheme()
    window.localStorage.setItem(THEME_KEYS.theme, 'mint')
    window.dispatchEvent(new StorageEvent('storage', { key: 'raven-side-menu', newValue: 'x' }))
    expect(useTheme.getState().theme).toBe('verdigris')
    stop()
  })
})

describe('index.html', () => {
  // The script that wears the theme before first paint is plain markup, so it spells these out.
  it("names the store's keys, the matching mode and the two defaults", () => {
    const page = readFileSync(new URL('../../index.html', import.meta.url), 'utf8')
    const named = [
      ...Object.values(THEME_KEYS),
      THEME_MODES.system,
      DEFAULT_THEME_CHOICE.lightTheme,
      DEFAULT_THEME_CHOICE.darkTheme,
    ]
    named.forEach((word) => expect(page).toContain(`'${word}'`))
  })
})
