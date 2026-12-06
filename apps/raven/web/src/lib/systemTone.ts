import { THEME_TONES, type ThemeTone } from '@raven/core'
import { useSyncExternalStore } from 'react'

// The device's light scheme.
export const LIGHT_SCHEME = '(prefers-color-scheme: light)'
const CHANGE = 'change'

type ToneOfProps = { isLight: boolean }

const toneOf = ({ isLight }: ToneOfProps): ThemeTone =>
  isLight ? THEME_TONES.light : THEME_TONES.dark

const isLight = (): boolean => window.matchMedia(LIGHT_SCHEME).matches

// The device's scheme now: light when it says so, dark otherwise.
export const systemTone = (): ThemeTone => toneOf({ isLight: isLight() })

// Tells `onChange` each time the device goes light or dark. Returns the way to stop.
export const followSystemTone = (onChange: () => void): (() => void) => {
  const scheme = window.matchMedia(LIGHT_SCHEME)
  scheme.addEventListener(CHANGE, onChange)
  return () => scheme.removeEventListener(CHANGE, onChange)
}

// The device's scheme, followed as it changes: which of the picker's two slots is showing.
export const useSystemTone = (): ThemeTone =>
  toneOf({ isLight: useSyncExternalStore(followSystemTone, isLight) })
