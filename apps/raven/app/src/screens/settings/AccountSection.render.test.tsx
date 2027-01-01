import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals'
import {
  APP_CLIENT_CALLS,
  type FetchLike,
  HTTP_METHODS,
  SCROBBLE_OUTCOMES,
  SCROBBLE_RETURNS,
} from '@raven/core'
import type { ApiForProps } from '@raven/native'
import type * as Native from '@raven/native'
import type { AppServer } from '@raven/native/headless'
import { SETTING_ROWS } from '@raven/ui/headless'
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native'
import { Linking } from 'react-native'

import type * as ProfilePicture from '@/platform/profilePicture'
import { PICTURE_OUTCOMES } from '@/platform/profilePicture'
import { APP_ROUTES } from '@/routes'
import { AccountSection } from '@/screens/settings/AccountSection'
import { SETTINGS_COPY } from '@/screens/settings/copy'
import { useActiveServer } from '@/stores/activeServer'
import { useScrobbleReturn } from '@/stores/scrobbleReturn'
import {
  type AccountData,
  accountDataOf,
  accountFetchOf,
  signInTestAccount,
} from '@/test/accountData'
import { answerSheetShown } from '@/test/actionSheet'
import {
  type AdminServerState,
  LAST_FM_PAGE,
  LISTEN_BRAINZ_LINKED,
  OWNER,
  PLAYBACK,
  UNLINKED,
  adminApi,
} from '@/test/adminServer'
import { NAS } from '@/test/homeServer'
import { createScreenClient, renderScreen, untilIdle, untilSettled } from '@/test/renderScreen'

const mockPush = jest.fn()
const mockServer: AdminServerState = { account: OWNER, playback: PLAYBACK, heard: [] }
const mockApi = (server: AppServer) => adminApi(mockServer)(server)
let mockAccount: AccountData = accountDataOf()
const mockAccountFetch: FetchLike = (url, init) => accountFetchOf(mockAccount)(url, init)
const mockPicture = jest.fn<typeof ProfilePicture.choosePicture>()

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, back: jest.fn(), canGoBack: () => true }),
}))
jest.mock('@/platform/profilePicture', () => ({
  ...jest.requireActual<typeof ProfilePicture>('@/platform/profilePicture'),
  choosePicture: () => mockPicture(),
}))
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

const AVATAR = 'data:image/webp;base64,UklGRg=='
const PROFILE = SETTINGS_COPY.profile
const SCROBBLING = SETTINGS_COPY.scrobbling
const { profile: PROFILE_ROWS, scrobbling: SCROBBLE_ROWS, signIn: SIGN_IN } = SETTING_ROWS

let client = createScreenClient()

const openAccount = async () => {
  await renderScreen({ ui: <AccountSection />, client })
  await untilSettled(client)
}

const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }))

const writes = () => mockServer.heard.filter(({ method }) => method !== HTTP_METHODS.get)

beforeEach(() => {
  jest.restoreAllMocks()
  mockPush.mockClear()
  mockPicture.mockReset()
  client = createScreenClient()
  mockServer.heard.length = 0
  mockServer.account = { ...OWNER, isOwner: false }
  mockServer.scrobbling = UNLINKED
  mockAccount = accountDataOf()
  useActiveServer.setState({ servers: [NAS], activeId: NAS.id })
  useScrobbleReturn.setState({ outcome: null })
  signInTestAccount()
})

afterEach(() => untilIdle(client))

describe('Account on a phone', () => {
  it("opens Sign in a TV, to approve a TV's code with this device", async () => {
    await openAccount()
    await press(SIGN_IN.enterCode)
    expect(mockPush).toHaveBeenCalledWith(APP_ROUTES.link)
    expect(screen.getByRole('button', { name: SIGN_IN.signOut })).toBeTruthy()
  })
})

describe('the profile', () => {
  it('wears the letter of the email address while the account has no profile', async () => {
    await openAccount()
    expect(screen.getByText('V', { includeHiddenElements: true })).toBeTruthy()
    expect(screen.getByText('viewer@example.com')).toBeTruthy()
    expect(screen.getByLabelText(PROFILE_ROWS.username).props.value).toBe('')
  })

  it('shows the picture and the username the account keeps, over its address', async () => {
    mockAccount = accountDataOf({ profile: { username: 'ada_99', avatar: AVATAR } })
    await openAccount()
    expect(screen.getByLabelText(PROFILE.pictureOf('ada_99')).props.source).toEqual({ uri: AVATAR })
    expect(screen.getByLabelText(PROFILE_ROWS.username).props.value).toBe('ada_99')
    expect(screen.getByText('viewer@example.com')).toBeTruthy()
  })

  it('says what is wrong with a username as it is typed, and saves one that will do', async () => {
    await openAccount()
    const field = screen.getByLabelText(PROFILE_ROWS.username)
    await fireEvent.changeText(field, 'ab')
    expect(screen.getByText(PROFILE.problems.tooShort)).toBeTruthy()
    await fireEvent.changeText(field, 'ada lovelace')
    expect(screen.getByText(PROFILE.problems.characters)).toBeTruthy()
    expect(
      screen.getByRole('button', { name: PROFILE.save }).props.accessibilityState,
    ).toMatchObject({ disabled: true })

    await fireEvent.changeText(field, ' Lovelace ')
    await press(PROFILE.save)
    expect(await screen.findByText(PROFILE.saved)).toBeTruthy()
    expect(mockAccount.profile).toEqual({ username: 'Lovelace', avatar: null })
    expect(await screen.findByText('Lovelace')).toBeTruthy()
  })

  it('says a username another account goes by is taken', async () => {
    mockAccount = accountDataOf({ takenUsernames: ['Lovelace'] })
    await openAccount()
    await fireEvent.changeText(screen.getByLabelText(PROFILE_ROWS.username), 'lovelace')
    await press(PROFILE.save)
    expect(await screen.findByText(PROFILE.taken)).toBeTruthy()
    expect(mockAccount.profile).toBeNull()
  })

  it('keeps the picture chosen from the device, then takes it away', async () => {
    mockPicture.mockResolvedValue({ outcome: PICTURE_OUTCOMES.chosen, avatar: AVATAR })
    await openAccount()
    await press(PROFILE.changePicture)
    await waitFor(() => expect(mockAccount.profile?.avatar).toBe(AVATAR))
    await untilSettled(client)
    expect(screen.getByLabelText(PROFILE.pictureOf('viewer@example.com'))).toBeTruthy()

    const sheets = answerSheetShown({ answer: PROFILE.removePicture })
    await press(PROFILE.changePicture)
    expect(sheets[0]?.options.slice(0, 2)).toEqual([PROFILE.choosePicture, PROFILE.removePicture])
    await waitFor(() => expect(mockAccount.profile?.avatar).toBeNull())
  })

  it('changes nothing when no picture is chosen, and says when one cannot be read', async () => {
    mockPicture.mockResolvedValue({ outcome: PICTURE_OUTCOMES.cancelled })
    await openAccount()
    await press(PROFILE.changePicture)
    await untilSettled(client)
    expect(screen.queryByText(PROFILE.badPicture)).toBeNull()
    expect(mockAccount.profile).toBeNull()

    mockPicture.mockResolvedValue({ outcome: PICTURE_OUTCOMES.unreadable })
    await press(PROFILE.changePicture)
    expect(await screen.findByText(PROFILE.badPicture)).toBeTruthy()
    expect(mockAccount.profile).toBeNull()
  })
})

describe('scrobbling', () => {
  it('links ListenBrainz with its token, sent once and never kept in the field', async () => {
    await openAccount()
    await press(SCROBBLING.linkService(SCROBBLE_ROWS.services.listenBrainz))
    const field = screen.getByLabelText(SCROBBLING.token)
    expect(field.props.secureTextEntry).toBe(true)
    await fireEvent.changeText(field, ' token-of-ada ')
    await press(SCROBBLE_ROWS.link)
    expect(await screen.findByText(SCROBBLE_ROWS.linkedAs('ada_99'))).toBeTruthy()
    expect(writes()).toEqual([
      {
        method: HTTP_METHODS.put,
        path: APP_CLIENT_CALLS.linkListenBrainz.path,
        body: { token: 'token-of-ada' },
      },
    ])
    expect(screen.queryByLabelText(SCROBBLING.token)).toBeNull()
  })

  it('unlinks a linked service', async () => {
    mockServer.scrobbling = LISTEN_BRAINZ_LINKED
    await openAccount()
    await press(SCROBBLING.unlinkService(SCROBBLE_ROWS.services.listenBrainz))
    expect(
      await screen.findByRole('button', {
        name: SCROBBLING.linkService(SCROBBLE_ROWS.services.listenBrainz),
      }),
    ).toBeTruthy()
  })

  it('says a service the server has no keys for is not set up, with nothing to press', async () => {
    await openAccount()
    expect(
      screen.getByLabelText(`${SCROBBLE_ROWS.services.lastFm}: ${SCROBBLE_ROWS.notSetUp}`),
    ).toBeTruthy()
    expect(
      screen.queryByRole('button', { name: SCROBBLING.linkService(SCROBBLE_ROWS.services.lastFm) }),
    ).toBeNull()
  })

  it("opens Last.fm's sign-in in the browser, and says how it went once it comes back", async () => {
    mockServer.scrobbling = UNLINKED.map((status) => ({ ...status, isAvailable: true }))
    const opened = jest.spyOn(Linking, 'openURL').mockResolvedValue()
    await openAccount()
    await press(SCROBBLING.linkService(SCROBBLE_ROWS.services.lastFm))
    expect(await screen.findByText(SCROBBLING.finishInBrowser)).toBeTruthy()
    expect(opened).toHaveBeenCalledWith(LAST_FM_PAGE)
    expect(writes()).toEqual([
      {
        method: HTTP_METHODS.post,
        path: APP_CLIENT_CALLS.startLastFm.path,
        body: { returnTo: SCROBBLE_RETURNS.raven },
      },
    ])

    await act(async () => useScrobbleReturn.getState().setOutcome(SCROBBLE_OUTCOMES.failed))
    expect(screen.getByText(SCROBBLING.outcomes[SCROBBLE_OUTCOMES.failed])).toBeTruthy()
    expect(screen.queryByText(SCROBBLING.finishInBrowser)).toBeNull()
  })
})
