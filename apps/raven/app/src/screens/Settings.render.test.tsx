import { beforeEach, describe, expect, it, jest } from '@jest/globals'
import {
  CAPTION_COLOURS,
  CAPTION_SIZES,
  ITEM_TYPES,
  MAX_HEIGHTS,
  REQUEST_STATUSES,
  THEMES,
  THEME_MODES,
  type TitleRequests,
  VIDEO_QUALITIES,
  VISUALIZERS,
  VISUALIZER_ORDER,
  themeOf,
} from '@raven/core'
import type { ApiForProps } from '@raven/native'
import type * as Native from '@raven/native'
import type { AppServer } from '@raven/native/headless'
import {
  SETTINGS_SECTIONS,
  SETTING_CHOICES,
  SETTING_ROWS,
  type SettingsSectionId,
  usePlayerPrefs,
} from '@raven/ui/headless'
import { fireEvent, screen } from '@testing-library/react-native'
import { StyleSheet, processColor } from 'react-native'

import { useAccountSession } from '@/account/session'
import { LAUNCH_LOOK, LOGO_TEST_IDS } from '@/layouts/Logo'
import { logoColoursOf } from '@/layouts/logoColours'
import { ADJUST_NAMES } from '@/layouts/settingsValue'
import { APP_ROUTES, ROUTE_TARGETS, hrefOf, settingsHrefOf } from '@/routes'
import { Home } from '@/screens/Home'
import { Settings } from '@/screens/Settings'
import { useActiveServer } from '@/stores/activeServer'
import { DEFAULT_APP_PREFS, useAppPrefs } from '@/stores/appPrefs'
import { signInTestAccount } from '@/test/accountData'
import { NAS, OTHER, homeApi } from '@/test/homeServer'
import { NATIVE_EVENTS } from '@/test/nativeEvents'
import { createScreenClient, renderScreen, untilSettled } from '@/test/renderScreen'
import { appThemeOf } from '@/theme/appTheme'

const mockBack = jest.fn()
const mockCanGoBack = jest.fn(() => true)
const mockReplace = jest.fn()
const mockDismissTo = jest.fn()
const mockPush = jest.fn()
// The section the address names, none for Settings itself.
type SectionParams = { section?: string }

const mockParams = jest.fn((): SectionParams => ({}))
// What the server answers for the caller's requests.
const REQUESTS: TitleRequests = {
  requests: [
    {
      type: ITEM_TYPES.movie,
      tmdbId: '438631',
      title: 'Dune',
      status: REQUEST_STATUSES.searching,
      requestedAt: '2026-11-20T15:00:00.000Z',
      isMine: true,
      isHeld: false,
      libraryItemId: null,
    },
    {
      type: ITEM_TYPES.show,
      tmdbId: '1399',
      title: 'Not mine',
      status: REQUEST_STATUSES.downloading,
      requestedAt: '2026-11-21T15:00:00.000Z',
      isMine: false,
      isHeld: false,
      libraryItemId: null,
    },
  ],
  budget: { limit: 5, left: 3, nextAt: null, isUnlimited: false },
  kinds: { movie: true, show: true },
}
const mockApi = jest.fn((server: AppServer) => ({
  ...homeApi(server),
  listRequests: async () => REQUESTS,
}))

const PHONE = { width: 390, height: 844 } as const
const TABLET = { width: 1210, height: 834 } as const
type TurnProps = { name: string; isOn: boolean }

type WindowSize = { width: number; height: number }

const mockWindow = jest.fn((): WindowSize => PHONE)

jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ ...mockWindow(), scale: 2, fontScale: 1 }),
}))
jest.mock('expo-router', () => ({
  useIsFocused: () => true,
  useLocalSearchParams: () => mockParams(),
  useRouter: () => ({
    back: mockBack,
    canGoBack: mockCanGoBack,
    dismissTo: mockDismissTo,
    push: mockPush,
    replace: mockReplace,
  }),
}))
jest.mock('@raven/native', () => ({
  ...jest.requireActual<typeof Native>('@raven/native'),
  apiFor: ({ server }: ApiForProps) => mockApi(server),
  openEventsFor: () => () => ({ addEventListener: () => {}, close: () => {} }),
  cookieJar: { read: async () => ({}), forget: async () => {} },
  secretStore: {
    getItemAsync: async () => null,
    setItemAsync: async () => {},
    deleteItemAsync: async () => {},
  },
}))

let client = createScreenClient()

const openSettings = async () => {
  await renderScreen({ ui: <Settings />, client })
  await untilSettled(client)
}

// Opens one section, as its address does.
const openSection = async (section: SettingsSectionId) => {
  mockParams.mockReturnValue({ section })
  await openSettings()
}

const linkNames = () => screen.getAllByRole('link').map((link) => link.props.accessibilityLabel)

type ScreenNode = ReturnType<typeof screen.getByText>

// The size a run of text is drawn at: its own, or that of the text it stands in.
const fontSizeOf = ({ props, parent }: ScreenNode): number =>
  StyleSheet.flatten(props.style)?.fontSize ?? (parent === null ? 0 : fontSizeOf(parent))

type PickProps = { label: string; now: string; choice: string }

// Opens a setting's sheet and answers it.
const pick = async ({ label, now, choice }: PickProps) => {
  await fireEvent.press(screen.getByRole('button', { name: `${label}: ${now}` }))
  await fireEvent.press(screen.getByRole('button', { name: choice }))
}

// The first light theme, which the default is not.
const LIGHT_THEME = THEMES.find((theme) => theme.tone !== themeOf(DEFAULT_APP_PREFS.theme).tone)

beforeEach(() => {
  jest.clearAllMocks()
  client = createScreenClient()
  mockWindow.mockReturnValue(PHONE)
  mockParams.mockReturnValue({})
  useAccountSession.setState({ session: null })
  useActiveServer.setState({ servers: [NAS, OTHER], activeId: NAS.id })
  useAppPrefs.setState(DEFAULT_APP_PREFS)
  usePlayerPrefs.setState(usePlayerPrefs.getInitialState())
})

describe("Settings' list on a phone", () => {
  it('lists every section of the viewer, each with what it is set to, and none of the server', async () => {
    await openSettings()
    expect(await screen.findByRole('link', { name: 'Requests 1' })).toBeTruthy()
    const names = screen.getAllByRole('link')
    expect(names).toHaveLength(9)
    expect(screen.getByRole('link', { name: 'Appearance One theme' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Playback Highest available' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Subtitles Medium, White' })).toBeTruthy()
    expect(screen.getByRole('link', { name: `Servers and libraries ${NAS.name}` })).toBeTruthy()
    expect(screen.queryByText('This server')).toBeNull()
    expect(screen.queryByRole('tab')).toBeNull()
  })

  it('opens on who is signed in', async () => {
    signInTestAccount()
    await openSettings()
    expect(linkNames()[0]).toBe('Account')
    expect(screen.getByRole('link', { name: 'Account' }).props.accessibilityHint).toBe(
      'viewer@example.com',
    )
    await fireEvent.press(screen.getByRole('link', { name: 'Account' }))
    expect(mockPush).toHaveBeenCalledWith(settingsHrefOf(SETTINGS_SECTIONS.account))
  })

  it('opens a section over the list, whose back row returns to it', async () => {
    await openSettings()
    await fireEvent.press(screen.getByRole('link', { name: /^Playback/u }))
    expect(mockPush).toHaveBeenCalledWith(settingsHrefOf(SETTINGS_SECTIONS.playback))

    await openSection(SETTINGS_SECTIONS.playback)
    expect(screen.getByRole('header', { name: 'Playback' })).toBeTruthy()
    await fireEvent.press(screen.getByRole('button', { name: 'Settings' }))
    expect(mockBack).toHaveBeenCalled()
  })

  it('shows the list for an address that names no section it has', async () => {
    mockParams.mockReturnValue({ section: 'advanced' })
    await openSettings()
    expect(screen.getByRole('header', { name: 'Settings' })).toBeTruthy()
  })

  it('leaves the sections a server gives out while there is none', async () => {
    useActiveServer.setState({ servers: [], activeId: 'gone' })
    await openSettings()
    expect(screen.queryByRole('link', { name: /^Requests/u })).toBeNull()
    expect(screen.queryByRole('link', { name: /^Downloads/u })).toBeNull()
    expect(screen.getByRole('link', { name: /^About/u })).toBeTruthy()
  })

  it('takes the viewer Home from the header without stacking another screen', async () => {
    await openSettings()
    await fireEvent.press(screen.getByRole('button', { name: 'Home' }))
    expect(mockDismissTo).toHaveBeenCalledWith(APP_ROUTES.home)
  })

  it('goes back from its Back', async () => {
    await openSettings()
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }))
    expect(mockBack).toHaveBeenCalled()
  })

  it('goes Home from its Back when it opened with nothing under it', async () => {
    mockCanGoBack.mockReturnValueOnce(false)
    await openSettings()
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }))
    expect(mockBack).not.toHaveBeenCalled()
    expect(mockReplace).toHaveBeenCalledWith(APP_ROUTES.home)
  })
})

describe('Settings on a tablet', () => {
  beforeEach(() => {
    mockWindow.mockReturnValue(TABLET)
  })

  it('lists the sections beside the one shown, which a press changes in place', async () => {
    signInTestAccount()
    await openSettings()
    expect(screen.getAllByRole('tab').map((tab) => tab.props.accessibilityLabel)).toEqual([
      'Account',
      'Appearance',
      'Playback',
      'Subtitles',
      'Audio',
      'Downloads',
      'Servers and libraries',
      'Requests',
      'About',
    ])
    expect(screen.getByRole('tab', { name: 'Account' }).props.accessibilityState).toMatchObject({
      selected: true,
    })
    expect(screen.getByRole('button', { name: SETTING_ROWS.signIn.signOut })).toBeTruthy()

    await fireEvent.press(screen.getByRole('tab', { name: 'Playback' }))
    expect(screen.getByRole('header', { name: 'Playback' })).toBeTruthy()
    expect(screen.getByRole('switch', { name: SETTING_ROWS.quality.conversion })).toBeTruthy()
    expect(screen.queryByRole('button', { name: SETTING_ROWS.signIn.signOut })).toBeNull()
    expect(mockPush).not.toHaveBeenCalled()
  })

  it('opens on the section the address names', async () => {
    await openSection(SETTINGS_SECTIONS.subtitles)
    expect(screen.getByRole('tab', { name: 'Subtitles' }).props.accessibilityState).toMatchObject({
      selected: true,
    })
  })
})

describe('Playback', () => {
  it('picks the video quality from a sheet that says what each choice means', async () => {
    await openSection(SETTINGS_SECTIONS.playback)
    const highest = SETTING_CHOICES.videoQuality[VIDEO_QUALITIES.highest]
    const p720 = SETTING_CHOICES.videoQuality[VIDEO_QUALITIES.p720]
    await fireEvent.press(
      screen.getByRole('button', { name: `${SETTING_ROWS.quality.video}: ${highest.label}` }),
    )
    expect(screen.getByText(p720.hint)).toBeTruthy()
    expect(
      screen.getByRole('button', { name: highest.label }).props.accessibilityState,
    ).toMatchObject({ selected: true })
    await fireEvent.press(screen.getByRole('button', { name: p720.label }))
    expect(usePlayerPrefs.getState().videoQuality).toBe(VIDEO_QUALITIES.p720)
    expect(screen.queryByText(p720.hint)).toBeNull()
  })

  it('caps the picture away from home at the height picked', async () => {
    await openSection(SETTINGS_SECTIONS.playback)
    await pick({ label: SETTING_ROWS.quality.away, now: '1080p', choice: '720p' })
    expect(useAppPrefs.getState().awayMaxHeight).toBe(MAX_HEIGHTS.hd)
  })

  it('turns the original file and conversion off and on', async () => {
    await openSection(SETTINGS_SECTIONS.playback)
    const { original, conversion } = SETTING_ROWS.quality
    const turn = async ({ name, isOn }: TurnProps) =>
      fireEvent(screen.getByRole('switch', { name }), NATIVE_EVENTS.valueChange, isOn)
    await turn({ name: original, isOn: false })
    await turn({ name: conversion, isOn: false })
    expect(useAppPrefs.getState()).toMatchObject({
      shouldPreferDirectPlay: false,
      isTranscodeAllowed: false,
    })
    await turn({ name: conversion, isOn: true })
    expect(useAppPrefs.getState().isTranscodeAllowed).toBe(true)
  })

  it('turns autoplay and skipping intros off', async () => {
    await openSection(SETTINGS_SECTIONS.playback)
    await fireEvent(
      screen.getByRole('switch', { name: SETTING_ROWS.upNext.autoplay }),
      NATIVE_EVENTS.valueChange,
      false,
    )
    await fireEvent(
      screen.getByRole('switch', { name: SETTING_ROWS.upNext.skipIntros }),
      NATIVE_EVENTS.valueChange,
      false,
    )
    expect(usePlayerPrefs.getState()).toMatchObject({ autoplay: false, autoSkipIntro: false })
  })

  it('moves the countdown and how long the controls linger, a screen reader by steps', async () => {
    await openSection(SETTINGS_SECTIONS.playback)
    const raise = async (name: string) =>
      fireEvent(screen.getByRole('adjustable', { name }), 'accessibilityAction', {
        nativeEvent: { actionName: ADJUST_NAMES.increment },
      })
    const { autoplayCountdownSeconds, controlsLingerSeconds } = usePlayerPrefs.getState()
    await raise(SETTING_ROWS.upNext.countdown)
    await raise(SETTING_ROWS.player.linger)
    expect(usePlayerPrefs.getState()).toMatchObject({
      autoplayCountdownSeconds: autoplayCountdownSeconds + 5,
      controlsLingerSeconds: controlsLingerSeconds + 1,
    })
    expect(
      screen.getByText(SETTING_ROWS.upNext.secondsFor(autoplayCountdownSeconds + 5)),
    ).toBeTruthy()
  })
})

describe('Subtitles and Audio', () => {
  it('keeps the subtitle size and colour picked on this device, in the line that shows them', async () => {
    await openSection(SETTINGS_SECTIONS.subtitles)
    const { size, colour, preview } = SETTING_ROWS.subtitles
    const before = fontSizeOf(screen.getByText(preview))
    await pick({ label: size, now: 'Medium', choice: 'Largest' })
    await pick({ label: colour, now: 'White', choice: 'Yellow' })
    expect(usePlayerPrefs.getState().captionStyle).toEqual({
      size: CAPTION_SIZES.largest,
      colour: CAPTION_COLOURS.yellow,
    })
    expect(fontSizeOf(screen.getByText(preview))).toBeGreaterThan(before)
  })

  it("offers Now Playing's equalizers and nothing about the sound, which no player here changes", async () => {
    await openSection(SETTINGS_SECTIONS.audio)
    const { rounded, skyline } = SETTING_CHOICES.visualizer
    expect(screen.getAllByRole('button').map((button) => button.props.accessibilityLabel)).toEqual([
      'Settings',
      `${SETTING_ROWS.nowPlaying.cover}: ${rounded.label}`,
    ])
    await fireEvent.press(
      screen.getByRole('button', { name: `${SETTING_ROWS.nowPlaying.cover}: ${rounded.label}` }),
    )
    VISUALIZER_ORDER.forEach((visualizer) =>
      expect(screen.getByText(SETTING_CHOICES.visualizer[visualizer].hint)).toBeTruthy(),
    )
    await fireEvent.press(screen.getByRole('button', { name: skyline.label }))
    expect(usePlayerPrefs.getState().visualizer).toBe(VISUALIZERS.skyline)
  })
})

describe('Requests and About', () => {
  it("lists the caller's own requests and where each stands", async () => {
    await openSection(SETTINGS_SECTIONS.requests)
    expect(await screen.findByLabelText(/^Dune: /u)).toBeTruthy()
    expect(screen.queryByLabelText(/^Not mine: /u)).toBeNull()
    expect(screen.getByText('3 of 5 requests left today')).toBeTruthy()
  })

  it("opens a requested title's own page", async () => {
    await openSection(SETTINGS_SECTIONS.requests)
    await fireEvent.press(await screen.findByRole('link', { name: /^Dune: / }))
    expect(mockPush).toHaveBeenCalledWith(
      hrefOf({ kind: ROUTE_TARGETS.upcoming, title: { type: ITEM_TYPES.movie, tmdbId: '438631' } }),
    )
  })

  it('names the version this build was made as', async () => {
    await openSection(SETTINGS_SECTIONS.about)
    expect(screen.getByLabelText(/^Version: /u)).toBeTruthy()
  })
})

describe('Appearance', () => {
  const DEFAULT_NAME = themeOf(DEFAULT_APP_PREFS.theme).name
  const { mode, one, light, dark } = SETTING_ROWS.theme
  const { system, single } = SETTING_CHOICES.themeMode

  it('matches the device: a theme for when it is light and one for when it is dark', async () => {
    await openSection(SETTINGS_SECTIONS.appearance)
    await pick({ label: mode, now: single.label, choice: system.label })
    expect(useAppPrefs.getState().themeMode).toBe(THEME_MODES.system)
    expect(screen.queryByRole('button', { name: new RegExp(`^${one}: `, 'u') })).toBeNull()
    expect(screen.getByRole('button', { name: `${dark}: Verdigris` })).toBeTruthy()

    await pick({ label: light, now: 'Patina', choice: 'Banana' })
    expect(useAppPrefs.getState()).toMatchObject({ lightTheme: 'banana', darkTheme: 'verdigris' })
    expect(screen.getByRole('button', { name: `${light}: Banana` })).toBeTruthy()
  })

  it('offers no date format while no one is signed in to keep it', async () => {
    await openSection(SETTINGS_SECTIONS.appearance)
    expect(screen.queryByText(SETTING_ROWS.dates.heading)).toBeNull()
  })

  it('wears a theme the moment it is picked: Home and Settings repaint, the logo with them', async () => {
    if (LIGHT_THEME === undefined) throw new Error('No light theme')
    const before = appThemeOf(DEFAULT_APP_PREFS.theme)
    const after = appThemeOf(LIGHT_THEME.id)
    const colourOf = (name: string): unknown =>
      StyleSheet.flatten(screen.getByRole('header', { name }).props.style)?.color ?? null
    // What the mark's body is painted with: the brush react-native-svg hands the native path.
    const markBody = (): unknown => screen.getByTestId(LOGO_TEST_IDS.body).props.fill
    const brushOf = (colour: string): object => ({ payload: processColor(colour) })
    mockParams.mockReturnValue({ section: SETTINGS_SECTIONS.appearance })
    await renderScreen({
      ui: (
        <>
          <Home />
          <Settings />
        </>
      ),
      client,
    })
    await untilSettled(client)
    await screen.findByRole('header', { name: 'Films' })
    expect(colourOf('Home')).toBe(before.palette.text)
    expect(colourOf('Appearance')).toBe(before.palette.text)
    expect(markBody()).toMatchObject(
      brushOf(logoColoursOf({ look: LAUNCH_LOOK, theme: before }).body),
    )

    await pick({ label: one, now: DEFAULT_NAME, choice: LIGHT_THEME.name })
    expect(useAppPrefs.getState().theme).toBe(LIGHT_THEME.id)
    expect(colourOf('Home')).toBe(after.palette.text)
    expect(colourOf('Films')).toBe(after.palette.text)
    expect(colourOf('Appearance')).toBe(after.palette.text)
    expect(after.palette.text).not.toBe(before.palette.text)
    expect(markBody()).toMatchObject(
      brushOf(logoColoursOf({ look: LAUNCH_LOOK, theme: after }).body),
    )
  })
})
