import {
  DEFAULT_PERSON_VIEW,
  type PersonView,
  isPersonView,
  DEFAULT_THEME_CHOICE,
  LIBRARY_DOWNLOADS_SORTS,
  type LibraryDownloadsSort,
  MAX_HEIGHTS,
  type MaxHeight,
  type ThemeChoice,
  isBoolean,
  isLibraryDownloadsSort,
  isMaxHeight,
  isRecord,
  themeChoiceIn,
  themeChoiceOf,
} from '@raven/core'
import { loadPersisted } from '@raven/native/headless'
import { UNCONFIGURED_STORAGE } from '@raven/ui/headless'
import { create } from 'zustand'
import { type StateStorage, createJSONStorage, persist } from 'zustand/middleware'
import { useShallow } from 'zustand/react/shallow'

// How large a TV's library grids draw their cards: the middle by default.
export const GRID_SIZES = { small: 'small', medium: 'medium', large: 'large' } as const

export type GridSize = (typeof GRID_SIZES)[keyof typeof GRID_SIZES]

const isGridSize = (value: unknown): value is GridSize =>
  Object.values(GRID_SIZES).some((size) => size === value)

// How Downloads lays out what is on the device: every group in one list, or under each library.
export const DOWNLOAD_GROUPINGS = { all: 'all', byLibrary: 'byLibrary' } as const

export type DownloadsGrouping = (typeof DOWNLOAD_GROUPINGS)[keyof typeof DOWNLOAD_GROUPINGS]

const isDownloadsGrouping = (value: unknown): value is DownloadsGrouping =>
  Object.values(DOWNLOAD_GROUPINGS).some((grouping) => grouping === value)

// The key the preferences are stored under.
export const APP_PREFS_KEY = 'raven-app-prefs'

/**
 * What this device keeps of the viewer's choices, beside the player's own preferences: first
 * the theme choice, one theme or one for each of the device's schemes, as the web keeps it.
 */
export type AppPrefsValues = ThemeChoice & {
  // Whether a file this device may refuse (a maybe in its table) is tried as it is first.
  shouldPreferDirectPlay: boolean
  // Whether the server may re-encode a file for this device; off, it only remuxes.
  isTranscodeAllowed: boolean
  /**
   * The tallest picture a transcode played from the server's public origin is asked for: one of
   * the heights the server's own cap offers (core's `MAX_HEIGHTS`).
   */
  awayMaxHeight: MaxHeight
  // How large a TV's library grids draw their cards.
  gridSize: GridSize
  // How Downloads lays out the finished downloads.
  downloadsGrouping: DownloadsGrouping
  // The order every library's own Downloads page lists its titles in, one for all of them.
  libraryDownloadsSort: LibraryDownloadsSort
  // Whether a Requests shelf's own page leaves out what is requested already, as the web keeps it.
  isHidingRequested: boolean
  // Whether a person's page shows their career timeline or their films, one choice for everyone.
  personView: PersonView
}

type AppPrefs = AppPrefsValues & {
  // Changes any of the preferences and keeps them on this device.
  change: (change: Partial<AppPrefsValues>) => void
}

/**
 * Every preference as a fresh install has it: the one default theme, the device's maybes tried as
 * they are, transcoding allowed, and a transcode away from home at 1080p, the server's own
 * default cap, which spares a NAS's CPU and a phone's data.
 */
export const DEFAULT_APP_PREFS: AppPrefsValues = {
  ...DEFAULT_THEME_CHOICE,
  shouldPreferDirectPlay: true,
  isTranscodeAllowed: true,
  awayMaxHeight: MAX_HEIGHTS.fullHd,
  gridSize: GRID_SIZES.medium,
  downloadsGrouping: DOWNLOAD_GROUPINGS.all,
  libraryDownloadsSort: LIBRARY_DOWNLOADS_SORTS.newest,
  isHidingRequested: false,
  personView: DEFAULT_PERSON_VIEW,
}

// What was read back, each preference kept only where it is one, the default otherwise.
const prefsOf = (saved: unknown): AppPrefsValues => {
  const kept = isRecord(saved) ? saved : {}
  return {
    ...themeChoiceOf(kept),
    shouldPreferDirectPlay: isBoolean(kept.shouldPreferDirectPlay)
      ? kept.shouldPreferDirectPlay
      : DEFAULT_APP_PREFS.shouldPreferDirectPlay,
    isTranscodeAllowed: isBoolean(kept.isTranscodeAllowed)
      ? kept.isTranscodeAllowed
      : DEFAULT_APP_PREFS.isTranscodeAllowed,
    awayMaxHeight: isMaxHeight(kept.awayMaxHeight)
      ? kept.awayMaxHeight
      : DEFAULT_APP_PREFS.awayMaxHeight,
    gridSize: isGridSize(kept.gridSize) ? kept.gridSize : DEFAULT_APP_PREFS.gridSize,
    downloadsGrouping: isDownloadsGrouping(kept.downloadsGrouping)
      ? kept.downloadsGrouping
      : DEFAULT_APP_PREFS.downloadsGrouping,
    libraryDownloadsSort: isLibraryDownloadsSort(kept.libraryDownloadsSort)
      ? kept.libraryDownloadsSort
      : DEFAULT_APP_PREFS.libraryDownloadsSort,
    isHidingRequested: isBoolean(kept.isHidingRequested)
      ? kept.isHidingRequested
      : DEFAULT_APP_PREFS.isHidingRequested,
    personView: isPersonView(kept.personView) ? kept.personView : DEFAULT_APP_PREFS.personView,
  }
}

/**
 * The theme and the playback choices Settings makes, for this device alone, persisted to
 * AsyncStorage and guarded when read. The player narrows the server's policy by them; they
 * never widen it.
 */
export const useAppPrefs = create<AppPrefs>()(
  persist(
    (set) => ({
      ...DEFAULT_APP_PREFS,
      change: (change) => set(change),
    }),
    {
      name: APP_PREFS_KEY,
      storage: createJSONStorage(() => UNCONFIGURED_STORAGE),
      skipHydration: true,
      partialize: ({
        themeMode,
        theme,
        lightTheme,
        darkTheme,
        shouldPreferDirectPlay,
        isTranscodeAllowed,
        awayMaxHeight,
        gridSize,
        downloadsGrouping,
        libraryDownloadsSort,
        isHidingRequested,
        personView,
      }) => ({
        themeMode,
        theme,
        lightTheme,
        darkTheme,
        shouldPreferDirectPlay,
        isTranscodeAllowed,
        awayMaxHeight,
        gridSize,
        downloadsGrouping,
        libraryDownloadsSort,
        isHidingRequested,
        personView,
      }),
      merge: (saved, current) => ({ ...current, ...prefsOf(saved) }),
    },
  ),
)

// The theme choice alone, so a picker re-renders only when the choice changes.
export const useThemeChoice = (): ThemeChoice => useAppPrefs(useShallow(themeChoiceIn))

type ConfigureAppPrefsProps = { storage: StateStorage }

// Gives the preferences their storage, AsyncStorage in the app, and reads them back from it.
export const configureAppPrefs = async ({ storage }: ConfigureAppPrefsProps) => {
  await loadPersisted({ store: useAppPrefs, storage })
}
