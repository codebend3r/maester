import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals'
import {
  APP_CLIENT_CALLS,
  DATE_FORMATS,
  DATE_FORMAT_LABELS,
  type FetchLike,
  HTTP_METHODS,
  MEMBER_STATUSES,
  QUALITIES,
} from '@raven/core'
import type { ApiForProps } from '@raven/native'
import type * as Native from '@raven/native'
import type { AppServer } from '@raven/native/headless'
import {
  SETTINGS_SECTIONS,
  SETTING_CHOICES,
  SETTING_ROWS,
  USERS_ACTION_COPY,
} from '@raven/ui/headless'
import { fireEvent, screen, waitFor, within } from '@testing-library/react-native'

import { Settings } from '@/screens/Settings'
import { SETTINGS_COPY } from '@/screens/settings/copy'
import { useActiveServer } from '@/stores/activeServer'
import {
  type AccountData,
  accountDataOf,
  accountFetchOf,
  signInTestAccount,
} from '@/test/accountData'
import {
  type AdminServerState,
  LISTEN_BRAINZ_LINKED,
  OWNER,
  PLAYBACK,
  WAITING,
  adminApi,
} from '@/test/adminServer'
import { NAS } from '@/test/homeServer'
import type * as NavigationFocus from '@/test/navigationFocus'
import { resetTestScreen } from '@/test/navigationFocus'
import { createScreenClient, renderScreen, untilIdle } from '@/test/renderScreen'

// The layouts pick their variant once, as they load, so the TV is set before anything does.
jest.mock('react-native/Libraries/Utilities/Platform', () => {
  const platform = jest.requireActual<{ default: object }>(
    'react-native/Libraries/Utilities/Platform',
  )
  Object.defineProperty(platform.default, 'isTV', { get: () => true })
  return platform
})
const mockServer: AdminServerState = { account: OWNER, playback: PLAYBACK, heard: [] }
const mockApi = (server: AppServer) => adminApi(mockServer)(server)
let mockAccount: AccountData = accountDataOf()
const mockAccountFetch: FetchLike = (url, init) => accountFetchOf(mockAccount)(url, init)
type SectionParams = { section?: string }

const mockParams = jest.fn((): SectionParams => ({}))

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
  openFetch: ((url, init) => mockAccountFetch(url, init)) satisfies FetchLike,
  openEventsFor: () => () => ({ addEventListener: () => {}, close: () => {} }),
  cookieJar: { read: async () => ({}), forget: async () => {} },
  secretStore: {
    getItemAsync: async () => null,
    setItemAsync: async () => {},
    deleteItemAsync: async () => {},
  },
}))

let client = createScreenClient()

const openSection = async (section: string) => {
  mockParams.mockReturnValue({ section })
  await renderScreen({ ui: <Settings />, client })
}

type PickProps = { label: string; row: string; choice: string }

// Presses a row and one of what its panel, named for the setting, offers.
const pick = async ({ label, row, choice }: PickProps) => {
  await fireEvent.press(await screen.findByRole('button', { name: row }))
  await fireEvent.press(within(screen.getByLabelText(label)).getByRole('button', { name: choice }))
}

const writes = () => mockServer.heard.filter(({ method }) => method !== HTTP_METHODS.get)

beforeEach(() => {
  client = createScreenClient()
  resetTestScreen()
  mockServer.heard.length = 0
  mockServer.account = OWNER
  mockServer.playback = PLAYBACK
  mockServer.scrobbling = LISTEN_BRAINZ_LINKED
  mockAccount = accountDataOf({ profile: { username: 'ada_99', avatar: null } })
  useActiveServer.setState({ servers: [NAS], activeId: NAS.id })
  signInTestAccount()
})

afterEach(() => untilIdle(client))

describe("the account's sections on a TV", () => {
  it('shows the profile and the linked services, with nothing to change them by', async () => {
    const { profile, scrobbling } = SETTING_ROWS
    await openSection(SETTINGS_SECTIONS.account)
    expect(await screen.findByText('ada_99')).toBeTruthy()
    expect(screen.getByText(profile.elsewhere)).toBeTruthy()
    expect(
      await screen.findByLabelText(
        `${scrobbling.services.listenBrainz}: ${scrobbling.linkedAs('ada_99')}`,
      ),
    ).toBeTruthy()
    expect(screen.queryByRole('button', { name: SETTINGS_COPY.profile.save })).toBeNull()
    expect(screen.queryByRole('button', { name: SETTINGS_COPY.profile.changePicture })).toBeNull()
    expect(screen.queryByRole('button', { name: /^Unlink/u })).toBeNull()
  })

  it('picks the date format from its panel and saves it on the account', async () => {
    const { format } = SETTING_ROWS.dates
    await openSection(SETTINGS_SECTIONS.appearance)
    await pick({
      label: format,
      row: `${format}: ${DATE_FORMAT_LABELS[DATE_FORMATS.monthFirst]}`,
      choice: DATE_FORMAT_LABELS[DATE_FORMATS.dayFirst],
    })
    await waitFor(() => expect(mockAccount.preferences?.dateFormat).toBe(DATE_FORMATS.dayFirst))
  })
})

describe("the server's sections on a TV", () => {
  it('opens on the section asked for once the account is known to be the owner', async () => {
    await openSection(SETTINGS_SECTIONS.streaming)
    await waitFor(() =>
      expect(screen.getByRole('tab', { name: 'Streaming' }).props.accessibilityState).toMatchObject(
        { selected: true },
      ),
    )
  })

  it("saves a setting picked from the TV's panel", async () => {
    const { quality } = SETTING_ROWS.conversion
    await openSection(SETTINGS_SECTIONS.streaming)
    await pick({
      label: quality,
      row: `${quality}: ${SETTING_CHOICES.quality[QUALITIES.medium].label}`,
      choice: SETTING_CHOICES.quality[QUALITIES.high].label,
    })
    await waitFor(() =>
      expect(writes()).toEqual([
        {
          method: HTTP_METHODS.put,
          path: APP_CLIENT_CALLS.setPlaybackSettings.path,
          body: { quality: QUALITIES.high },
        },
      ]),
    )
  })

  it('turns a server switch off with a press, saying which it is', async () => {
    const { markers } = SETTING_ROWS.titles
    await openSection(SETTINGS_SECTIONS.library)
    const row = await screen.findByRole('switch', { name: markers })
    expect(row.props.accessibilityState).toMatchObject({ checked: true })
    await fireEvent.press(row)
    await waitFor(() =>
      expect(screen.getByRole('switch', { name: markers }).props.accessibilityState).toMatchObject({
        checked: false,
      }),
    )
  })

  it('reads Remote access and says where it is changed', async () => {
    const { enable, elsewhere, hostname } = SETTING_ROWS.remoteConnection
    await openSection(SETTINGS_SECTIONS.remoteAccess)
    expect(
      await screen.findByLabelText(`${enable}: ${SETTINGS_COPY.remoteAccess.off}`),
    ).toBeTruthy()
    expect(screen.getByText(elsewhere)).toBeTruthy()
    expect(screen.queryByLabelText(hostname)).toBeNull()
    expect(screen.queryByRole('button', { name: SETTING_ROWS.bandwidth.apply })).toBeNull()
    expect(screen.queryByRole('button', { name: /again/u })).toBeNull()
  })

  it("lets an account in from its row's panel", async () => {
    await openSection(SETTINGS_SECTIONS.users)
    await pick({
      label: WAITING.email,
      row: `${WAITING.email}: ${USERS_ACTION_COPY.approve}`,
      choice: USERS_ACTION_COPY.approve,
    })
    await waitFor(() =>
      expect(writes().map(({ body }) => body)).toEqual([{ status: MEMBER_STATUSES.approved }]),
    )
  })

  it("shows a member none of the server's", async () => {
    mockServer.account = { ...OWNER, isOwner: false }
    await openSection(SETTINGS_SECTIONS.streaming)
    await waitFor(() =>
      expect(mockServer.heard.map(({ path }) => path)).toContain(APP_CLIENT_CALLS.getMe.path),
    )
    await untilIdle(client)
    expect(screen.queryByRole('tab', { name: 'Streaming' })).toBeNull()
    expect(screen.getByRole('tab', { name: 'Account' }).props.accessibilityState).toMatchObject({
      selected: true,
    })
    expect(mockServer.heard.map(({ path }) => path)).not.toContain(
      APP_CLIENT_CALLS.getPlaybackSettings.path,
    )
  })
})
