import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals'
import { ApiError, type Home, type MediaTicket, SERVERS_CAP } from '@raven/core'
import type * as Native from '@raven/native'
import {
  AUTH_OUTCOMES,
  type AuthOutcome,
  DEVICE_SCAN_COPY,
  RAVEN_SERVER,
} from '@raven/native/headless'
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import {
  fakeDeviceSignInServer,
  fakePasswordResetServer,
  mediaItemFor,
} from '@raven/native/testing'

import { useAccountSession } from '@/account/session'
import { SCAN_NOTES } from '@/layouts/copy'
import type * as DevicePlatform from '@/platform/devicePlatform'
import { DEVICE_KINDS, type DeviceKind } from '@/platform/platform'
import { APP_ROUTES } from '@/routes'
import { SIGN_IN_COPY } from '@/screens/copy'
import { SignIn } from '@/screens/SignIn'
import { useActiveServer } from '@/stores/activeServer'

const HOME: Home = { inProgress: [{ media: mediaItemFor({ id: 7 }), poster: null }], shelves: [] }
const SESSION = {
  accessToken: 'access',
  refreshToken: 'refresh',
  expiresAt: 1,
  userId: 'u1',
  email: 'viewer@example.com',
}

const mockDismissTo = jest.fn<(href: string) => void>()
// An iPhone unless a test stands in an iPad.
const mockDeviceKind = jest.fn<() => DeviceKind>(() => DEVICE_KINDS.iphone)
type MockSignInCallbackProps = { email: string; password: string }

const mockSignIn = jest.fn<(input: MockSignInCallbackProps) => Promise<AuthOutcome>>()
const getHome = jest.fn<() => Promise<Home>>()
const getMediaTicket = jest.fn<(id: number) => Promise<MediaTicket>>()
const mockApiFor = jest.fn((_server: unknown) => ({ getHome, getMediaTicket }))

jest.mock('expo-router', () => ({
  useRouter: () => ({ dismissTo: mockDismissTo }),
}))
jest.mock('@/platform/devicePlatform', () => ({
  ...jest.requireActual<typeof DevicePlatform>('@/platform/devicePlatform'),
  deviceKind: () => mockDeviceKind(),
}))
jest.mock('@raven/native', () => ({
  ...jest.requireActual<typeof Native>('@raven/native'),
  apiFor: (server: unknown) => mockApiFor(server),
  cookieJar: { forget: async () => {} },
  secretStore: {
    getItemAsync: async () => null,
    setItemAsync: async () => {},
    deleteItemAsync: async () => {},
  },
}))

type SignInWithProps = { email: string; password: string }

const signInWith = async ({ email, password }: SignInWithProps) => {
  await fireEvent.changeText(screen.getByLabelText('Email'), email)
  await fireEvent.changeText(screen.getByLabelText('Password'), password)
  await fireEvent.press(screen.getByRole('button', { name: 'Sign in' }))
}

const signInAsViewer = () => signInWith({ email: SESSION.email, password: 'hunter2' })

describe('SignIn', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockDeviceKind.mockReturnValue(DEVICE_KINDS.iphone)
    useActiveServer.setState({ servers: [], activeId: RAVEN_SERVER.id })
    useAccountSession.setState({ signIn: mockSignIn })
    mockSignIn.mockResolvedValue({ kind: AUTH_OUTCOMES.ok, session: SESSION })
    getHome.mockResolvedValue(HOME)
    getMediaTicket.mockResolvedValue({ ticket: 't', expiresAt: 1 })
  })

  it("signs in with the account's email and password, then goes Home on the one server", async () => {
    await render(<SignIn />)
    await signInWith({ email: ' viewer@example.com ', password: 'hunter2' })

    expect(mockSignIn).toHaveBeenCalledWith({ email: 'viewer@example.com', password: 'hunter2' })
    expect(getMediaTicket).toHaveBeenCalledWith(7)
    expect(mockDismissTo).toHaveBeenCalledWith(APP_ROUTES.home)
    expect(useActiveServer.getState()).toMatchObject({
      servers: [{ id: RAVEN_SERVER.id }],
      activeId: RAVEN_SERVER.id,
    })
  })

  it('asks for both an email and a password before calling anyone', async () => {
    await render(<SignIn />)
    await signInWith({ email: '', password: 'hunter2' })
    expect(await screen.findByText('Enter your email and password.')).toBeTruthy()
    expect(mockSignIn).not.toHaveBeenCalled()
  })

  it("shows the account service's words when it refuses", async () => {
    mockSignIn.mockResolvedValue({
      kind: AUTH_OUTCOMES.refused,
      message: 'Wrong password.',
      code: null,
    })
    await render(<SignIn />)
    await signInAsViewer()
    expect(await screen.findByText('Wrong password.')).toBeTruthy()
    expect(mockDismissTo).not.toHaveBeenCalled()
  })

  it("says so when raven can't be reached", async () => {
    mockSignIn.mockResolvedValue({ kind: AUTH_OUTCOMES.unreachable })
    await render(<SignIn />)
    await signInAsViewer()
    expect(await screen.findByText(/Couldn't reach raven/)).toBeTruthy()
    expect(mockDismissTo).not.toHaveBeenCalled()
  })

  it('submits once while a submit is still running', async () => {
    mockSignIn.mockReturnValue(new Promise(() => {}))
    await render(<SignIn />)
    await signInAsViewer()
    await fireEvent.press(screen.getByRole('button', { name: 'Sign in' }))
    expect(mockSignIn).toHaveBeenCalledTimes(1)
  })

  it('says so when the device keeps as many servers as it can, and stays', async () => {
    const full = Array.from({ length: SERVERS_CAP }, (_, n) => ({
      id: `7c9e6679-7425-40de-944b-${String(n).padStart(12, '0')}`,
      name: `nas${n}`,
      origin: `http://nas${n}:8080`,
      addedAt: n,
    }))
    useActiveServer.setState({ servers: full, activeId: RAVEN_SERVER.id })
    await render(<SignIn />)
    await signInAsViewer()
    expect(await screen.findByText(/as many servers as it can/)).toBeTruthy()
    expect(mockDismissTo).not.toHaveBeenCalled()
  })

  it("shows the spec's words when the server hands out no tickets, then goes Home", async () => {
    getMediaTicket.mockRejectedValue(new ApiError({ status: 503, message: 'no secret' }))
    await render(<SignIn />)
    await signInAsViewer()

    expect(await screen.findByText(SIGN_IN_COPY.ticketsOff)).toBeTruthy()
    expect(SIGN_IN_COPY.ticketsOff).toBe(
      "This server can't hand out media tickets. Set RAVEN_MEDIA_SECRET on it to play in the app",
    )
    expect(mockDismissTo).not.toHaveBeenCalled()
    expect(useActiveServer.getState().activeId).toBe(RAVEN_SERVER.id)

    await fireEvent.press(screen.getByRole('button', { name: 'Continue' }))
    expect(mockDismissTo).toHaveBeenCalledWith(APP_ROUTES.home)
  })

  describe('Forgot password?', () => {
    const offline = globalThis.fetch
    const server = fakePasswordResetServer()

    beforeEach(() => {
      server.reset()
      globalThis.fetch = server.fetch
    })

    afterEach(() => {
      globalThis.fetch = offline
    })

    const forgot = () => fireEvent.press(screen.getByRole('button', { name: 'Forgot password?' }))

    it('emails the typed address a link to choose a new password, and says so', async () => {
      await render(<SignIn />)
      await fireEvent.changeText(screen.getByLabelText('Email'), ' viewer@example.com ')
      await forgot()
      expect(await screen.findByText(SIGN_IN_COPY.reset.sent)).toBeTruthy()
      expect(server.asked()).toEqual(['viewer@example.com'])
      expect(mockSignIn).not.toHaveBeenCalled()
    })

    it('asks for the email first and sends nothing without one', async () => {
      await render(<SignIn />)
      await forgot()
      expect(await screen.findByText(SIGN_IN_COPY.reset.needsEmail)).toBeTruthy()
      expect(server.asked()).toEqual([])
    })

    it('says when it was asked too soon', async () => {
      server.answerWith(429)
      await render(<SignIn />)
      await fireEvent.changeText(screen.getByLabelText('Email'), SESSION.email)
      await forgot()
      expect(await screen.findByText(SIGN_IN_COPY.reset.rateLimited)).toBeTruthy()
    })

    it('says one thing at a time: a sign-in error takes the place of the reset notice', async () => {
      mockSignIn.mockResolvedValue({ kind: AUTH_OUTCOMES.unreachable })
      await render(<SignIn />)
      await fireEvent.changeText(screen.getByLabelText('Email'), SESSION.email)
      await forgot()
      await screen.findByText(SIGN_IN_COPY.reset.sent)
      await signInAsViewer()
      expect(await screen.findByText(/Couldn't reach raven/)).toBeTruthy()
      expect(screen.queryByText(SIGN_IN_COPY.reset.sent)).toBeNull()
    })
  })

  describe('with a server that offers a code', () => {
    const offline = globalThis.fetch
    const server = fakeDeviceSignInServer()

    beforeEach(() => {
      server.reset()
      globalThis.fetch = server.fetch
    })

    afterEach(() => {
      globalThis.fetch = offline
    })

    it('shows an iPad the code to scan beside the form, naming the iPad', async () => {
      mockDeviceKind.mockReturnValue(DEVICE_KINDS.ipad)
      await render(<SignIn />)
      expect(await screen.findByText(DEVICE_SCAN_COPY.title)).toBeTruthy()
      expect(screen.getByText(SCAN_NOTES[DEVICE_KINDS.ipad])).toBeTruthy()
      expect(screen.getByLabelText(DEVICE_SCAN_COPY.qrLabel)).toBeTruthy()
      expect(screen.getByText(DEVICE_SCAN_COPY.orOpen(server.address))).toBeTruthy()
      expect(screen.getByLabelText(`Code ${server.spokenCode}`)).toBeTruthy()
      expect(screen.getByLabelText('Email')).toBeTruthy()
    })

    it('signs an iPad in with the session a phone approved the code for, with nothing typed', async () => {
      mockDeviceKind.mockReturnValue(DEVICE_KINDS.ipad)
      await render(<SignIn />)
      await screen.findByText(DEVICE_SCAN_COPY.title)
      server.approve({
        accessToken: 'access',
        refreshToken: 'refresh',
        expiresIn: 3600,
        userId: 'u2',
        email: 'phone@example.com',
      })
      await waitFor(() =>
        expect(useAccountSession.getState().session?.email).toBe('phone@example.com'),
      )
      expect(mockSignIn).not.toHaveBeenCalled()
    })

    it.each([DEVICE_KINDS.iphone, DEVICE_KINDS.ipad, DEVICE_KINDS.androidPhone])(
      'shows an %s one code and only one, naming the device, with the form whole',
      async (kind) => {
        mockDeviceKind.mockReturnValue(kind)
        await render(<SignIn />)
        await screen.findByText(DEVICE_SCAN_COPY.title)
        expect(screen.getAllByLabelText(DEVICE_SCAN_COPY.qrLabel)).toHaveLength(1)
        expect(screen.getByText(SCAN_NOTES[kind])).toBeTruthy()
        expect(server.started()).toEqual([SIGN_IN_COPY.deviceNames[kind]])
        expect(screen.getByLabelText('Email')).toBeTruthy()
        expect(screen.getByLabelText('Password')).toBeTruthy()
      },
    )

    it('signs a phone in with its keyboard while its code is up', async () => {
      await render(<SignIn />)
      await screen.findByText(DEVICE_SCAN_COPY.title)
      await signInAsViewer()
      expect(mockDismissTo).toHaveBeenCalledWith(APP_ROUTES.home)
    })
  })
})
