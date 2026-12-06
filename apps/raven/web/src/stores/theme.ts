import {
  type ThemeChoice,
  type ThemeId,
  type ThemeMode,
  type ThemeTone,
  themeChoiceOf,
  themeFor,
  withThemePicked,
} from '@raven/core'
import { create } from 'zustand'
import { devtools } from 'zustand/middleware'
import { followSystemTone, systemTone } from '@/lib/systemTone'

/**
 * Where each part of the choice is kept, as a bare word; index.html reads them before first
 * paint. `theme` is the key an older Raven kept its one theme under, so that choice carries over.
 */
export const THEME_KEYS = {
  themeMode: 'raven-theme-mode',
  theme: 'raven-theme',
  lightTheme: 'raven-theme-light',
  darkTheme: 'raven-theme-dark',
} as const satisfies Record<keyof ThemeChoice, string>

const isThemeKey = (key: string | null): boolean =>
  Object.values(THEME_KEYS).some((kept) => kept === key)

const STORAGE = 'storage'

const keptPart = (key: string): string | null => {
  try {
    return window.localStorage.getItem(key)
  } catch {
    // Storage refused, as in a locked-down private window: the default it is.
    return null
  }
}

const readChoice = (): ThemeChoice =>
  themeChoiceOf({
    themeMode: keptPart(THEME_KEYS.themeMode),
    theme: keptPart(THEME_KEYS.theme),
    lightTheme: keptPart(THEME_KEYS.lightTheme),
    darkTheme: keptPart(THEME_KEYS.darkTheme),
  })

const keepChoice = (choice: ThemeChoice): void => {
  try {
    window.localStorage.setItem(THEME_KEYS.themeMode, choice.themeMode)
    window.localStorage.setItem(THEME_KEYS.theme, choice.theme)
    window.localStorage.setItem(THEME_KEYS.lightTheme, choice.lightTheme)
    window.localStorage.setItem(THEME_KEYS.darkTheme, choice.darkTheme)
  } catch {
    // Storage refused: the theme still changes, for this visit only.
  }
}

// Puts a theme on the page, and its ground on the browser's own chrome.
const applyTheme = (theme: ThemeId) => {
  const root = document.documentElement
  root.dataset.theme = theme
  const ground = getComputedStyle(root).getPropertyValue('--color-night').trim()
  if (ground) document.querySelector('meta[name="theme-color"]')?.setAttribute('content', ground)
}

type PickProps = {
  theme: ThemeId
  // The slot the theme is for while Raven matches the device; the one theme ignores it.
  tone: ThemeTone
}

type ThemeState = {
  // The theme worn now: the one theme, or the one for the device's scheme.
  theme: ThemeId
  choice: ThemeChoice
  // Keeps a theme on this device, as the one theme or a scheme's own, and wears what that asks for.
  pick: (props: PickProps) => void
  // Matches the device or wears one theme, kept on this device.
  setMode: (mode: ThemeMode) => void
}

type WornState = Pick<ThemeState, 'theme' | 'choice'>

// A choice, and the theme it asks for on this device now.
const wornFor = (choice: ThemeChoice): WornState => ({
  choice,
  theme: themeFor({ choice, tone: systemTone() }),
})

// Wears what a choice asks for now. Returns what the store holds of it.
const wear = (choice: ThemeChoice): WornState => {
  const worn = wornFor(choice)
  applyTheme(worn.theme)
  return worn
}

// The theme this device wears and the choice behind it, kept across visits.
export const useTheme = create<ThemeState>()(
  devtools(
    (set, get) => {
      const change = (choice: ThemeChoice) => {
        keepChoice(choice)
        set(wear(choice))
      }
      return {
        ...wornFor(readChoice()),
        pick: ({ theme, tone }) => {
          const { choice } = get()
          change({ ...choice, ...withThemePicked({ choice, tone, theme }) })
        },
        setMode: (themeMode) => change({ ...get().choice, themeMode }),
      }
    },
    { name: 'raven/theme' },
  ),
)

/**
 * Wears the saved theme, then follows the device as it goes light or dark and a choice made
 * in another tab, which the browser announces with a `storage` event. Returns the way to stop.
 */
export const followTheme = (): (() => void) => {
  applyTheme(useTheme.getState().theme)
  const onStorage = (event: StorageEvent) => {
    if (isThemeKey(event.key)) useTheme.setState(wear(readChoice()))
  }
  const stopSystem = followSystemTone(() => useTheme.setState(wear(useTheme.getState().choice)))
  window.addEventListener(STORAGE, onStorage)
  return () => {
    window.removeEventListener(STORAGE, onStorage)
    stopSystem()
  }
}
