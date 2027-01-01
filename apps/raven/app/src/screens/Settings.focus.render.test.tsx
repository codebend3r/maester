import { beforeEach, describe, expect, it, jest } from '@jest/globals'
import { MAX_HEIGHTS, THEMES, THEME_MODES, themeOf } from '@raven/core'
import type { ApiForProps } from '@raven/native'
import type * as Native from '@raven/native'
import {
  SETTINGS_SECTIONS,
  SETTING_CHOICES,
  SETTING_ROWS,
  usePlayerPrefs,
} from '@raven/ui/headless'
import { fireEvent, screen, within } from '@testing-library/react-native'
import { ActionSheetIOS, StyleSheet } from 'react-native'

import { Settings } from '@/screens/Settings'
import { useActiveServer } from '@/stores/activeServer'
import { DEFAULT_APP_PREFS, useAppPrefs } from '@/stores/appPrefs'
import { signInTestAccount } from '@/test/accountData'
import { NAS, OTHER, homeApi } from '@/test/homeServer'
import type * as NavigationFocus from '@/test/navigationFocus'
import { resetTestScreen } from '@/test/navigationFocus'
import { NATIVE_EVENTS } from '@/test/nativeEvents'
import { createScreenClient, renderScreen, untilSettled } from '@/test/renderScreen'
import { appThemeOf } from '@/theme/appTheme'

// The layouts pick their variant once, as they load, so the TV is set before anything does.
jest.mock('react-native/Libraries/Utilities/Platform', () => {
  const platform = jest.requireActual<{ default: object }>(
    'react-native/Libraries/Utilities/Platform',
  )
  Object.defineProperty(platform.default, 'isTV', { get: () => true })
  return platform
})
type SectionParams = { section?: string }

const mockParams = jest.fn((): SectionParams => ({}))
const mockApi = jest.fn(homeApi)

jest.mock('expo-router', () => ({
  ...jest.requireActual<typeof NavigationFocus>('@/test/navigationFocus').navigationFocusMocks,
  useLocalSearchParams: () => mockParams(),
  useRouter: () => ({ push: jest.fn(), back: jest.fn(), canGoBack: () => true }),
}))
jest.mock(
  '@/layouts/tvFocus',
  () => jest.requireActual<typeof NavigationFocus>('@/test/navigationFocus').tvFocusMocks,
)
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

// Whatever on screen asks for the remote's focus, by its label.
const preferred = (): unknown[] =>
  [
    ...screen.queryAllByRole('tab'),
    ...screen.queryAllByRole('button'),
    ...screen.queryAllByRole('switch'),
  ]
    .filter((node) => node.props.hasTVPreferredFocus === true)
    .map((node) => node.props.accessibilityLabel)

let client = createScreenClient()

const openSettings = async () => {
  await renderScreen({ ui: <Settings />, client })
  await untilSettled(client)
}

// Moves the remote along the list to a section, which shows it.
const landOn = (name: string) => fireEvent(screen.getByRole('tab', { name }), NATIVE_EVENTS.focus)

type PickProps = { label: string; now: string; choice: string }

// Opens a setting's panel and presses one of its choices.
const pick = async ({ label, now, choice }: PickProps) => {
  await fireEvent.press(screen.getByRole('button', { name: `${label}: ${now}` }))
  await fireEvent.press(within(screen.getByLabelText(label)).getByRole('button', { name: choice }))
}

const DEFAULT_THEME_NAME = themeOf(DEFAULT_APP_PREFS.theme).name
const LIGHT_THEME = THEMES.find((theme) => theme.tone !== themeOf(DEFAULT_APP_PREFS.theme).tone)
const { mode, one, light, dark } = SETTING_ROWS.theme
const { system, single } = SETTING_CHOICES.themeMode

describe('Settings on a TV', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    client = createScreenClient()
    mockParams.mockReturnValue({})
    resetTestScreen()
    signInTestAccount()
    useActiveServer.setState({ servers: [NAS, OTHER], activeId: NAS.id })
    useAppPrefs.setState(DEFAULT_APP_PREFS)
    usePlayerPrefs.setState(usePlayerPrefs.getInitialState())
  })

  it('lists the sections a TV has, with no Downloads, since it keeps none', async () => {
    await openSettings()
    expect(screen.getAllByRole('tab').map((tab) => tab.props.accessibilityLabel)).toEqual([
      'Account',
      'Appearance',
      'Playback',
      'Subtitles',
      'Audio',
      'Servers and libraries',
      'Requests',
      'About',
    ])
  })

  it('opens with the remote on the section shown, and only as it opens', async () => {
    await openSettings()
    expect(preferred()).toEqual(['Account'])
    await landOn('Account')
    expect(preferred()).toEqual([])
  })

  it('opens on the section its address names', async () => {
    mockParams.mockReturnValue({ section: SETTINGS_SECTIONS.playback })
    await openSettings()
    expect(preferred()).toEqual(['Playback'])
  })

  it('shows each section as the remote moves along the list', async () => {
    await openSettings()
    await landOn('Playback')
    expect(screen.getByRole('tab', { name: 'Playback' }).props.accessibilityState).toMatchObject({
      selected: true,
    })
    expect(screen.getByRole('header', { name: 'Playback' })).toBeTruthy()
    await landOn('Subtitles')
    expect(screen.getByRole('header', { name: 'Subtitles' })).toBeTruthy()
    expect(screen.queryByRole('switch', { name: SETTING_ROWS.quality.conversion })).toBeNull()
  })

  it('lets go of the opening focus for whatever the remote reaches first', async () => {
    mockParams.mockReturnValue({ section: SETTINGS_SECTIONS.playback })
    await openSettings()
    await fireEvent(
      screen.getByRole('switch', { name: SETTING_ROWS.quality.original }),
      NATIVE_EVENTS.focus,
    )
    expect(preferred()).toEqual([])
  })

  it('offers Sign out and no Sign in a TV, since a TV is what signs in', async () => {
    await openSettings()
    expect(screen.getByRole('button', { name: SETTING_ROWS.signIn.signOut })).toBeTruthy()
    expect(screen.queryByRole('button', { name: SETTING_ROWS.signIn.enterCode })).toBeNull()
  })

  it('picks the theme from a panel the remote moves through, on the theme in use', async () => {
    if (LIGHT_THEME === undefined) throw new Error('No light theme')
    const sheet = jest.spyOn(ActionSheetIOS, 'showActionSheetWithOptions')
    await openSettings()
    await landOn('Appearance')
    await fireEvent.press(screen.getByRole('button', { name: `${one}: ${DEFAULT_THEME_NAME}` }))
    const panel = within(screen.getByLabelText(one))
    const options = panel.getAllByRole('button')
    expect(options.map((option) => option.props.accessibilityLabel)).toEqual(
      THEMES.map((theme) => theme.name),
    )
    expect(
      options
        .filter((option) => option.props.hasTVPreferredFocus === true)
        .map((option) => option.props.accessibilityLabel),
    ).toEqual([DEFAULT_THEME_NAME])

    await fireEvent.press(panel.getByRole('button', { name: LIGHT_THEME.name }))
    expect(sheet).not.toHaveBeenCalled()
    expect(useAppPrefs.getState().theme).toBe(LIGHT_THEME.id)
  })

  it('matches the device from the remote, picking Banana for when it is light', async () => {
    await openSettings()
    await landOn('Appearance')
    await pick({ label: mode, now: single.label, choice: system.label })
    expect(useAppPrefs.getState().themeMode).toBe(THEME_MODES.system)
    await pick({ label: light, now: 'Patina', choice: 'Banana' })
    expect(useAppPrefs.getState()).toMatchObject({ lightTheme: 'banana', darkTheme: 'verdigris' })
    expect(screen.getByRole('button', { name: `${dark}: Verdigris` })).toBeTruthy()
  })

  it('wears a theme the moment it is picked: the page, its cards and the focus ring', async () => {
    if (LIGHT_THEME === undefined) throw new Error('No light theme')
    const { palette } = appThemeOf(LIGHT_THEME.id)
    const styleOf = (node: ReturnType<typeof screen.getByRole>) =>
      StyleSheet.flatten(node.props.style)
    await openSettings()
    await landOn('Appearance')
    await pick({ label: one, now: DEFAULT_THEME_NAME, choice: LIGHT_THEME.name })
    expect(styleOf(screen.getByRole('header', { name: 'Settings' }))?.color ?? null).toBe(
      palette.text,
    )
    const row = () => screen.getByRole('button', { name: `${one}: ${LIGHT_THEME.name}` })
    await fireEvent(row(), NATIVE_EVENTS.focus)
    expect(styleOf(row())?.borderColor ?? null).toBe(palette.text)
  })

  it('turns a setting on and off with a press, saying which it is', async () => {
    await openSettings()
    await landOn('Playback')
    const conversion = () => screen.getByRole('switch', { name: SETTING_ROWS.quality.conversion })
    expect(conversion().props.accessibilityState).toMatchObject({ checked: true })
    await fireEvent.press(conversion())
    expect(useAppPrefs.getState().isTranscodeAllowed).toBe(false)
    expect(conversion().props.accessibilityState).toMatchObject({ checked: false })
  })

  it('caps the picture away from home from a panel that says what each size means', async () => {
    await openSettings()
    await landOn('Playback')
    const label = SETTING_ROWS.quality.away
    await fireEvent.press(screen.getByRole('button', { name: `${label}: 1080p` }))
    const panel = within(screen.getByLabelText(label))
    const uhd = SETTING_CHOICES.maxHeight[MAX_HEIGHTS.uhd]
    expect(panel.getByText(uhd.hint)).toBeTruthy()
    await fireEvent.press(panel.getByRole('button', { name: uhd.label }))
    expect(useAppPrefs.getState().awayMaxHeight).toBe(MAX_HEIGHTS.uhd)
  })
})
