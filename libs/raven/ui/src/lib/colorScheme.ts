import { THEME_TONES, type ThemeTone } from '@raven/core'
import { useSyncExternalStore } from 'react'

// The media query a device matches while its scheme is light.
export const LIGHT_SCHEME = '(prefers-color-scheme: light)'

const QUERY_EVENTS = { change: 'change' } as const

type ToneOfProps = { isLight: boolean }

const toneOf = ({ isLight }: ToneOfProps): ThemeTone =>
  isLight ? THEME_TONES.light : THEME_TONES.dark

const isLight = (): boolean => window.matchMedia(LIGHT_SCHEME).matches

// The device's scheme now: light when it says so, dark otherwise.
export const systemTone = (): ThemeTone => toneOf({ isLight: isLight() })

// Tells `onChange` each time the device goes light or dark. Returns the way to stop.
export const followColorScheme = (onChange: () => void): (() => void) => {
  const scheme = window.matchMedia(LIGHT_SCHEME)
  scheme.addEventListener(QUERY_EVENTS.change, onChange)
  return () => scheme.removeEventListener(QUERY_EVENTS.change, onChange)
}

// The device's scheme, followed as it changes.
export const useSystemTone = (): ThemeTone =>
  toneOf({ isLight: useSyncExternalStore(followColorScheme, isLight) })
