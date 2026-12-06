import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals'
import type * as Core from '@raven/core'
import { DEFAULT_THEME_CHOICE, THEME_MODES, THEME_TONES, type ThemeTone } from '@raven/core'

import { DEFAULT_APP_PREFS, useAppPrefs } from '@/stores/appPrefs'
import { useDeviceTone } from '@/stores/deviceTone'
import { followDeviceTone, followSystemLook } from '@/theme/systemLook'
import { followTheme } from '@/theme/useTheme'

type MockListener = (preferences: { colorScheme: ThemeTone }) => void

type MockSystem = {
  // The device's own scheme.
  device: ThemeTone
  // The tone raven set, which the system reports in place of the device's; null once taken off.
  override: ThemeTone | null
  listeners: Set<MockListener>
}

const mockSystem: MockSystem = { device: THEME_TONES.light, override: null, listeners: new Set() }

/**
 * The system as React Native's `Appearance` shows it: an override hides the device's scheme,
 * and every change, raven's own included, is told to the listeners.
 */
jest.mock('react-native/Libraries/Utilities/Appearance', () => {
  const { THEME_TONES: mockTones } = jest.requireActual<typeof Core>('@raven/core')
  const said = () => mockSystem.override ?? mockSystem.device
  const tell = () => mockSystem.listeners.forEach((listener) => listener({ colorScheme: said() }))
  return {
    __esModule: true,
    getColorScheme: said,
    setColorScheme: (scheme: string) => {
      mockSystem.override = Object.values(mockTones).find((tone) => tone === scheme) ?? null
      tell()
    },
    addChangeListener: (listener: MockListener) => {
      mockSystem.listeners.add(listener)
      return { remove: () => mockSystem.listeners.delete(listener) }
    },
  }
})

const deviceGoes = (tone: ThemeTone) => {
  mockSystem.device = tone
  mockSystem.listeners.forEach((listener) => listener({ colorScheme: mockSystem.override ?? tone }))
}

describe('followDeviceTone', () => {
  const stops: (() => void)[] = []

  beforeEach(() => {
    mockSystem.device = THEME_TONES.light
    mockSystem.override = null
    useAppPrefs.setState(DEFAULT_APP_PREFS)
    useDeviceTone.setState({ tone: THEME_TONES.dark, isLookForced: false })
  })

  afterEach(() => {
    stops.splice(0).forEach((stop) => stop())
  })

  it("keeps the device's own tone while raven forces its one theme's, so Match device wears its theme at once", () => {
    stops.push(followDeviceTone())
    expect(useDeviceTone.getState().tone).toBe(THEME_TONES.light)

    stops.push(followSystemLook())
    expect(mockSystem.override).toBe(THEME_TONES.dark)
    expect(useDeviceTone.getState().tone).toBe(THEME_TONES.light)

    const worn: string[] = []
    stops.push(followTheme({ apply: ({ theme }) => worn.push(theme.id) }))
    useAppPrefs.getState().change({ themeMode: THEME_MODES.system })
    expect(worn.slice(1)).toEqual([DEFAULT_THEME_CHOICE.lightTheme])
    expect(mockSystem.override).toBeNull()
  })

  it('follows the device as it goes light or dark while Raven matches it', () => {
    useAppPrefs.getState().change({ themeMode: THEME_MODES.system })
    stops.push(followDeviceTone())
    stops.push(followSystemLook())

    deviceGoes(THEME_TONES.dark)
    expect(useDeviceTone.getState().tone).toBe(THEME_TONES.dark)
    deviceGoes(THEME_TONES.light)
    expect(useDeviceTone.getState().tone).toBe(THEME_TONES.light)
  })
})
