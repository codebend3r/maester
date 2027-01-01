import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals'
import {
  APP_CLIENT_CALLS,
  DEFAULT_DATE_FORMAT,
  DEFAULT_REMOTE_ACCESS_SETTINGS,
  HTTP_METHODS,
  LIBRARY_WORK_KINDS,
  MEMBER_STATUSES,
  REACHABILITY_PROBLEMS,
  REMOTE_ACCESS_STATES,
  type RemoteAccessStatus,
  SCAN_STATES,
  TRANSCODINGS,
  signedUpLabel,
} from '@raven/core'
import type { ApiForProps } from '@raven/native'
import type * as Native from '@raven/native'
import { type AppServer, RESET_NOTICES } from '@raven/native/headless'
import { fakePasswordResetServer } from '@raven/native/testing'
import {
  REACHABILITY_PROBLEM_COPY,
  SETTINGS_SECTIONS,
  SETTING_CHOICES,
  SETTING_ROWS,
  USERS_ACTION_COPY,
} from '@raven/ui/headless'
import { fireEvent, screen, waitFor } from '@testing-library/react-native'
import { Alert, type AlertButton, StyleSheet } from 'react-native'

import { useAccountSession } from '@/account/session'
import { settingsHrefOf } from '@/routes'
import { Settings } from '@/screens/Settings'
import { SETTINGS_COPY } from '@/screens/settings/copy'
import { useActiveServer } from '@/stores/activeServer'
import { answerSheetShown } from '@/test/actionSheet'
import {
  type AdminServerState,
  OWNER,
  PLAYBACK,
  REMOTE_ACCESS,
  SIGNED_IN,
  WAITING,
  WAITING_SIGNED_UP_AT,
  adminApi,
} from '@/test/adminServer'
import { FILMS, NAS, SERIES } from '@/test/homeServer'
import { NATIVE_EVENTS } from '@/test/nativeEvents'
import { createScreenClient, renderScreen, untilIdle } from '@/test/renderScreen'
import { CODE_FONT } from '@/theme/fonts'

const mockServer: AdminServerState = { account: OWNER, playback: PLAYBACK, heard: [] }
const mockApi = (server: AppServer) => adminApi(mockServer)(server)
type SectionParams = { section?: string }

const mockParams = jest.fn((): SectionParams => ({}))
const mockPush = jest.fn()

jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 390, height: 844, scale: 3, fontScale: 1 }),
}))
jest.mock('expo-router', () => ({
  useIsFocused: () => true,
  useLocalSearchParams: () => mockParams(),
  useRouter: () => ({ push: mockPush, back: jest.fn(), canGoBack: () => true }),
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

const writes = () => mockServer.heard.filter(({ method }) => method !== HTTP_METHODS.get)

const paths = () => mockServer.heard.map(({ path }) => path)

let client = createScreenClient()

const openSection = async (section: string) => {
  mockParams.mockReturnValue({ section })
  await renderScreen({ ui: <Settings />, client })
}

const findButton = (name: string | RegExp) => screen.findByRole('button', { name })

const press = async (name: string | RegExp) => fireEvent.press(await findButton(name))

beforeEach(() => {
  jest.restoreAllMocks()
  mockPush.mockClear()
  mockParams.mockReturnValue({})
  client = createScreenClient()
  mockServer.heard.length = 0
  mockServer.account = OWNER
  mockServer.playback = PLAYBACK
  mockServer.remoteAccess = REMOTE_ACCESS
  mockServer.libraries = [FILMS, SERIES]
  useActiveServer.setState({ servers: [NAS], activeId: NAS.id })
  useAccountSession.setState({ session: SIGNED_IN })
})

afterEach(() => untilIdle(client))

describe("the server's sections in the phone's list", () => {
  it('shows its owner This server, each section with what it is set to', async () => {
    await renderScreen({ ui: <Settings />, client })
    expect(await screen.findByRole('header', { name: 'This server' })).toBeTruthy()
    expect(await screen.findByRole('link', { name: 'Streaming 1080p, Medium' })).toBeTruthy()
    expect(await screen.findByRole('link', { name: 'Remote access Off' })).toBeTruthy()
    expect(
      await screen.findByRole('link', { name: `Users ${SETTING_ROWS.users.countWaiting(1)}` }),
    ).toBeTruthy()
    await fireEvent.press(screen.getByRole('link', { name: /^Streaming/u }))
    expect(mockPush).toHaveBeenCalledWith(settingsHrefOf(SETTINGS_SECTIONS.streaming))
  })

  it('shows a member none of them and asks the server for none of it', async () => {
    mockServer.account = { ...OWNER, isOwner: false }
    await renderScreen({ ui: <Settings />, client })
    await waitFor(() =>
      expect(paths().toSorted()).toEqual(
        [APP_CLIENT_CALLS.getMe.path, APP_CLIENT_CALLS.listRequests.path].toSorted(),
      ),
    )
    expect(screen.queryByText('This server')).toBeNull()
    expect(screen.queryByRole('link', { name: /^Users/u })).toBeNull()
  })
})

describe('Streaming', () => {
  it('saves a change to the server and shows it at once', async () => {
    const on = SETTING_CHOICES.transcoding[TRANSCODINGS.on].label
    const remuxOnly = SETTING_CHOICES.transcoding[TRANSCODINGS.remuxOnly].label
    await openSection(SETTINGS_SECTIONS.streaming)
    await press(`${SETTING_ROWS.conversion.server}: ${on}`)
    await press(remuxOnly)
    await waitFor(() =>
      expect(writes()).toEqual([
        {
          method: HTTP_METHODS.put,
          path: APP_CLIENT_CALLS.setPlaybackSettings.path,
          body: { transcoding: TRANSCODINGS.remuxOnly },
        },
      ]),
    )
    expect(await findButton(`${SETTING_ROWS.conversion.server}: ${remuxOnly}`)).toBeTruthy()
  })

  it('resets Streaming and Library only once it has asked', async () => {
    mockServer.playback = {
      ...PLAYBACK,
      settings: { ...PLAYBACK.settings, transcoding: TRANSCODINGS.remuxOnly },
    }
    await openSection(SETTINGS_SECTIONS.streaming)
    await press(SETTING_ROWS.defaults.reset)
    expect(screen.getByText(SETTINGS_COPY.reset.question)).toBeTruthy()
    await press(SETTINGS_COPY.cancel)
    expect(writes()).toEqual([])

    await press(SETTING_ROWS.defaults.reset)
    await press(SETTINGS_COPY.reset.confirm)
    expect(await screen.findByText(SETTINGS_COPY.reset.done)).toBeTruthy()
    expect(writes().map(({ path }) => path)).toEqual([
      APP_CLIENT_CALLS.setPlaybackSettings.path,
      APP_CLIENT_CALLS.setDisplaySettings.path,
    ])
  })

  it('has nothing to reset while everything is at its default', async () => {
    await openSection(SETTINGS_SECTIONS.streaming)
    const reset = await findButton(SETTING_ROWS.defaults.reset)
    expect(reset.props.accessibilityState).toMatchObject({ disabled: true })
    expect(screen.getByText(SETTING_ROWS.defaults.atDefaults)).toBeTruthy()
  })
})

describe('Library', () => {
  it('lists what runs over the libraries and stops all of it', async () => {
    mockServer.libraries = [
      { ...FILMS, scan: { ...FILMS.scan, state: SCAN_STATES.indexing } },
      SERIES,
    ]
    await openSection(SETTINGS_SECTIONS.library)
    expect(
      await screen.findByLabelText(
        `${FILMS.name}: ${SETTING_ROWS.scans.working[LIBRARY_WORK_KINDS.fullScan]}`,
      ),
    ).toBeTruthy()
    expect(screen.queryByText(SERIES.name)).toBeNull()
    await press(SETTING_ROWS.scans.cancelAll)
    await waitFor(() => expect(writes()).toHaveLength(1))
    expect(writes()[0]?.path).toBe(APP_CLIENT_CALLS.cancelScan.path.replace(':id', `${FILMS.id}`))
  })

  it('says no scan is running while none is', async () => {
    await openSection(SETTINGS_SECTIONS.library)
    expect(await screen.findByText(SETTING_ROWS.scans.none)).toBeTruthy()
    expect(
      screen.getByRole('button', { name: SETTING_ROWS.scans.cancelAll }).props.accessibilityState,
    ).toMatchObject({ disabled: true })
  })
})

describe('Remote access', () => {
  const { remoteConnection: CONNECTION, remoteStatus: STATUS, bandwidth: BANDWIDTH } = SETTING_ROWS

  const statusIs = (status: RemoteAccessStatus) => {
    mockServer.remoteAccess = { ...REMOTE_ACCESS, status }
  }

  it('shows the addresses in the fixed-width face', async () => {
    await openSection(SETTINGS_SECTIONS.remoteAccess)
    const address = await screen.findByText(/^192\.168\.1\.20/u)
    expect(StyleSheet.flatten(address.props.style)?.fontFamily).toBe(CODE_FONT)
    expect(screen.getByText('Remote access is off.')).toBeTruthy()
  })

  it('sends the whole form at Apply and check, and nothing before it', async () => {
    await openSection(SETTINGS_SECTIONS.remoteAccess)
    await fireEvent(
      await screen.findByRole('switch', { name: CONNECTION.enable }),
      NATIVE_EVENTS.valueChange,
      true,
    )
    await fireEvent.changeText(screen.getByLabelText(CONNECTION.hostname), 'raven.example.com')
    await fireEvent.changeText(screen.getByLabelText(CONNECTION.publicPort), '8443')
    await fireEvent.changeText(screen.getByLabelText(BANDWIDTH.upload), '40')
    expect(writes()).toEqual([])
    await press(BANDWIDTH.apply)
    await waitFor(() =>
      expect(writes()).toEqual([
        {
          method: HTTP_METHODS.put,
          path: APP_CLIENT_CALLS.setRemoteAccess.path,
          body: {
            ...DEFAULT_REMOTE_ACCESS_SETTINGS,
            isEnabled: true,
            hostname: 'raven.example.com',
            publicPort: 8443,
            uploadMbps: 40,
          },
        },
      ]),
    )
  })

  it('applies nothing while a port is no number, and says why', async () => {
    await openSection(SETTINGS_SECTIONS.remoteAccess)
    await fireEvent.changeText(await screen.findByLabelText(CONNECTION.publicPort), 'web')
    expect(screen.getByText(SETTINGS_COPY.remoteAccess.badNumber)).toBeTruthy()
    expect(
      screen.getByRole('button', { name: BANDWIDTH.apply }).props.accessibilityState,
    ).toMatchObject({ disabled: true })
  })

  it('checks again without changing a setting, and says what stands in the way', async () => {
    statusIs({
      state: REMOTE_ACCESS_STATES.unreachable,
      problem: REACHABILITY_PROBLEMS.timeout,
      publicAddress: null,
      resolved: [],
      checkedAt: '2026-12-31T10:00:00.000Z',
    })
    await openSection(SETTINGS_SECTIONS.remoteAccess)
    expect(
      await screen.findByText(REACHABILITY_PROBLEM_COPY[REACHABILITY_PROBLEMS.timeout]),
    ).toBeTruthy()
    await press(STATUS.checkAgain)
    await waitFor(() => expect(writes().map(({ body }) => body)).toEqual([{}]))
  })
})

describe('Users', () => {
  const menuOf = (email: string) => SETTINGS_COPY.users.more(email)

  const statusWrite = (status: string) => ({
    method: HTTP_METHODS.post,
    path: APP_CLIENT_CALLS.setMemberStatus.path.replace(':id', WAITING.id),
    body: { status },
  })

  it('approves an account waiting for it, saying when it signed up', async () => {
    await openSection(SETTINGS_SECTIONS.users)
    expect(
      await screen.findByText(
        signedUpLabel({ signedUpAt: WAITING_SIGNED_UP_AT, format: DEFAULT_DATE_FORMAT }) ?? '',
      ),
    ).toBeTruthy()
    await press(USERS_ACTION_COPY.approveFor(WAITING.email))
    await waitFor(() => expect(writes()).toEqual([statusWrite(MEMBER_STATUSES.approved)]))
  })

  it("offers nothing on the owner's own row", async () => {
    await openSection(SETTINGS_SECTIONS.users)
    expect(await screen.findByText(SETTING_ROWS.users.owner)).toBeTruthy()
    expect(screen.getByText(OWNER.email)).toBeTruthy()
    expect(screen.queryByRole('button', { name: menuOf(OWNER.email) })).toBeNull()
  })

  it('asks before removing access, offering to suspend the account instead', async () => {
    const asked: { title: string; buttons: AlertButton[] } = { title: '', buttons: [] }
    jest.spyOn(Alert, 'alert').mockImplementation((title, _message, buttons) => {
      asked.title = title ?? ''
      asked.buttons = buttons ?? []
    })
    answerSheetShown({ answer: USERS_ACTION_COPY.remove })
    await openSection(SETTINGS_SECTIONS.users)
    await press(menuOf(WAITING.email))
    expect(asked.title).toBe(SETTING_ROWS.users.removeAsk(WAITING.email))
    expect(asked.buttons.map(({ text }) => text)).toEqual([
      SETTINGS_COPY.cancel,
      SETTING_ROWS.users.suspend,
      USERS_ACTION_COPY.remove,
    ])
    expect(writes()).toEqual([])
    asked.buttons.find(({ text }) => text === SETTING_ROWS.users.suspend)?.onPress?.()
    await waitFor(() => expect(writes()).toEqual([statusWrite(MEMBER_STATUSES.suspended)]))
  })

  describe('a password reset', () => {
    const offline = globalThis.fetch
    const resets = fakePasswordResetServer()

    beforeEach(() => {
      resets.reset()
      globalThis.fetch = resets.fetch
      answerSheetShown({ answer: USERS_ACTION_COPY.reset })
    })

    afterEach(() => {
      globalThis.fetch = offline
    })

    it('emails the account a link to choose a new password, and changes no access', async () => {
      await openSection(SETTINGS_SECTIONS.users)
      await press(menuOf(WAITING.email))
      expect(
        await screen.findByText(SETTINGS_COPY.users.reset[RESET_NOTICES.sent](WAITING.email)),
      ).toBeTruthy()
      expect(resets.asked()).toEqual([WAITING.email])
      expect(writes()).toEqual([])
    })

    it('says when the account was sent one a moment ago', async () => {
      resets.answerWith(429)
      await openSection(SETTINGS_SECTIONS.users)
      await press(menuOf(WAITING.email))
      expect(
        await screen.findByText(
          SETTINGS_COPY.users.reset[RESET_NOTICES.rateLimited](WAITING.email),
        ),
      ).toBeTruthy()
    })
  })
})
