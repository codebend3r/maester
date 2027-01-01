import { beforeEach, describe, expect, it } from 'bun:test'
import {
  PERSON_VIEWS,
  DEFAULT_THEME,
  DEFAULT_THEME_CHOICE,
  LIBRARY_DOWNLOADS_SORTS,
  MAX_HEIGHTS,
  THEMES,
  THEME_MODES,
} from '@raven/core'
import type { StateStorage } from 'zustand/middleware'

import {
  APP_PREFS_KEY,
  DEFAULT_APP_PREFS,
  DOWNLOAD_GROUPINGS,
  GRID_SIZES,
  configureAppPrefs,
  useAppPrefs,
} from '@/stores/appPrefs'

const memoryStorage = (entries: [string, string][] = []) => {
  const items = new Map(entries)
  const storage: StateStorage = {
    getItem: (name) => items.get(name) ?? null,
    setItem: (name, value) => {
      items.set(name, value)
    },
    removeItem: (name) => {
      items.delete(name)
    },
  }
  return { storage, items }
}

// The last theme on the list, which is not the default.
const CONTRAST = THEMES[THEMES.length - 1]?.id ?? DEFAULT_THEME
const BANANA = THEMES.find((theme) => theme.name === 'Banana')?.id ?? DEFAULT_THEME

const prefsOf = () => {
  const {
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
  } = useAppPrefs.getState()
  return {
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
  }
}

describe('useAppPrefs', () => {
  beforeEach(() => useAppPrefs.setState(DEFAULT_APP_PREFS))

  it('starts on the one default theme, preferring direct play, transcoding, 1080p away, medium grids and every download in one list, a person on their timeline', () => {
    expect(prefsOf()).toEqual({
      ...DEFAULT_THEME_CHOICE,
      shouldPreferDirectPlay: true,
      isTranscodeAllowed: true,
      awayMaxHeight: MAX_HEIGHTS.fullHd,
      gridSize: GRID_SIZES.medium,
      downloadsGrouping: DOWNLOAD_GROUPINGS.all,
      libraryDownloadsSort: LIBRARY_DOWNLOADS_SORTS.newest,
      isHidingRequested: false,
      personView: PERSON_VIEWS.timeline,
    })
  })

  it('keeps every change across a relaunch', async () => {
    const { storage, items } = memoryStorage()
    await configureAppPrefs({ storage })
    const { change } = useAppPrefs.getState()
    change({ theme: CONTRAST })
    change({ themeMode: THEME_MODES.system, lightTheme: BANANA, darkTheme: BANANA })
    change({ isTranscodeAllowed: false, awayMaxHeight: MAX_HEIGHTS.hd })
    change({ shouldPreferDirectPlay: false })
    change({ gridSize: GRID_SIZES.large })
    change({ downloadsGrouping: DOWNLOAD_GROUPINGS.byLibrary })
    change({ libraryDownloadsSort: LIBRARY_DOWNLOADS_SORTS.title })
    change({ isHidingRequested: true })
    change({ personView: PERSON_VIEWS.films })

    // What the next launch reads is what this one wrote, before anything there changes it.
    const relaunch = memoryStorage([...items])
    useAppPrefs.setState(DEFAULT_APP_PREFS)
    await configureAppPrefs({ storage: relaunch.storage })
    expect(prefsOf()).toEqual({
      themeMode: THEME_MODES.system,
      theme: CONTRAST,
      lightTheme: BANANA,
      darkTheme: BANANA,
      shouldPreferDirectPlay: false,
      isTranscodeAllowed: false,
      awayMaxHeight: MAX_HEIGHTS.hd,
      gridSize: GRID_SIZES.large,
      downloadsGrouping: DOWNLOAD_GROUPINGS.byLibrary,
      libraryDownloadsSort: LIBRARY_DOWNLOADS_SORTS.title,
      isHidingRequested: true,
      personView: PERSON_VIEWS.films,
    })
  })

  it('falls back to the default for each value it cannot use, and keeps the rest', async () => {
    const saved = {
      state: {
        themeMode: 'sometimes',
        theme: 'neon',
        lightTheme: 'banana',
        darkTheme: 7,
        shouldPreferDirectPlay: 'no',
        isTranscodeAllowed: false,
        awayMaxHeight: 480,
        gridSize: 'huge',
        downloadsGrouping: 'byShelf',
        libraryDownloadsSort: 'loudest',
        isHidingRequested: 'yes',
        personView: 'map',
      },
      version: 0,
    }
    const { storage } = memoryStorage([[APP_PREFS_KEY, JSON.stringify(saved)]])
    await configureAppPrefs({ storage })
    expect(prefsOf()).toEqual({
      ...DEFAULT_APP_PREFS,
      lightTheme: BANANA,
      isTranscodeAllowed: false,
    })
  })

  it('starts from the defaults when what it kept is not JSON or not its own', async () => {
    await configureAppPrefs({ storage: memoryStorage([[APP_PREFS_KEY, 'not json']]).storage })
    expect(prefsOf()).toEqual(DEFAULT_APP_PREFS)
    await configureAppPrefs({ storage: memoryStorage([[APP_PREFS_KEY, '{"state":7}']]).storage })
    expect(prefsOf()).toEqual(DEFAULT_APP_PREFS)
  })
})
