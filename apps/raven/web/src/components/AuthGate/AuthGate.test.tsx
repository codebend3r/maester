import { playPathOf } from '@/desktop/paths'
import { afterEach, describe, expect, it, spyOn } from 'bun:test'
import { QueryClientProvider, onlineManager, useQueryClient } from '@tanstack/react-query'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import {
  ApiError,
  AUTH_CONFIG_STATES,
  AUTH_REFUSALS,
  AUTH_ROUTES,
  type AuthConfig,
  DESKTOP_PATHS,
  MEMBER_STATUSES,
  PAGE_PATHS,
  watchPageOf,
} from '@raven/core'
import { BROWSER_PLAY_PATH, browserPlayPathOf } from '@/browserDownloads/paths'
import { AuthGate } from '@/components/AuthGate/AuthGate'
import { api, homeApi } from '@/lib/api'
import { KEY_PREFIXES, useActiveServer } from '@raven/ui/headless'
import { queryClient } from '@/lib/queryClient'
import { signOut } from '@/lib/session'
import { AUTH_SESSION_STATUSES } from '@raven/ui/auth'
import { useAuthSession } from '@/stores/authSession'
import { useServerReach } from '@/stores/serverReach'
import {
  SIGNED_IN,
  fakeAccount,
  fakeAuthClient,
  fakeSession,
  readyConfig,
  SESSION_PAGE,
} from '@/test/authClient'
import { Where } from '@/test/authPage'
import { asBrowserDownloads, fakeEngine } from '@/test/browserDownloads'
import { asDesktop, FILE_ID } from '@/test/desktop'
import { renderWithProviders } from '@/test/render'
import { MELEYS_ID, MELEYS_ORIGIN } from '@/test/servers'

type RenderGateProps = {
  authConfig?: AuthConfig | null
  isSignedIn?: boolean
  route?: string
}

const renderGate = ({
  authConfig = readyConfig,
  isSignedIn = true,
  route = '/libraries/3?x=1',
}: RenderGateProps = {}) => {
  useAuthSession.setState({
    status: AUTH_SESSION_STATUSES.ready,
    session: isSignedIn ? SIGNED_IN : null,
  })
  return renderWithProviders({
    authConfig,
    route,
    ui: (
      <Routes>
        <Route element={<AuthGate />}>
          <Route path="*" element={<p>Library</p>} />
        </Route>
        <Route path={AUTH_ROUTES.signIn} element={<Where />} />
        <Route path={AUTH_ROUTES.pending} element={<Where />} />
      </Routes>
    ),
  })
}

type RefusedProps = { status: number; reason: ApiError['refusal'] }

const refused = ({ status, reason }: RefusedProps) =>
  new ApiError({ status, message: 'Refused', refusal: reason })

describe('AuthGate', () => {
  const getMe = spyOn(api, 'getMe')
  const getAuthConfig = spyOn(homeApi, 'getAuthConfig')

  afterEach(() => {
    getMe.mockReset()
    getAuthConfig.mockReset()
    queryClient.clear()
  })

  it('shows a loading screen until the account is read', () => {
    getMe.mockImplementation(() => new Promise(() => undefined))
    renderGate()
    expect(screen.getByRole('status')).toHaveTextContent('Loading')
    expect(screen.queryByText('Library')).toBeNull()
  })

  describe('with no network', () => {
    // The gate is still on screen here, so it hears the network come back.
    afterEach(() => act(() => onlineManager.setOnline(true)))

    it('says the device is offline instead of loading for ever', () => {
      getMe.mockImplementation(() => new Promise(() => undefined))
      onlineManager.setOnline(false)
      renderGate()
      expect(screen.getByRole('heading', { name: 'You are offline' })).toBeInTheDocument()
      expect(screen.queryByText('Library')).toBeNull()
    })

    it('goes back to reading the account once the network returns', async () => {
      getMe.mockResolvedValue(fakeAccount())
      onlineManager.setOnline(false)
      renderGate()
      act(() => onlineManager.setOnline(true))
      expect(await screen.findByText('Library')).toBeInTheDocument()
      expect(screen.queryByRole('heading', { name: 'You are offline' })).toBeNull()
    })

    it('keeps a download playing', () => {
      getMe.mockImplementation(() => new Promise(() => undefined))
      onlineManager.setOnline(false)
      renderGate({ route: playPathOf(FILE_ID) })
      expect(screen.getByText('Library')).toBeInTheDocument()
    })
  })

  it('keeps a download playing while the account is read', () => {
    getMe.mockImplementation(() => new Promise(() => undefined))
    renderGate({ route: playPathOf(FILE_ID) })
    expect(screen.getByText('Library')).toBeInTheDocument()
    expect(screen.queryByText('Loading')).toBeNull()
  })

  it('keeps a download playing when the account cannot be read', async () => {
    getMe.mockRejectedValue(
      refused({
        status: 503,
        reason: { reason: AUTH_REFUSALS.unavailable, message: 'Accounts are unavailable.' },
      }),
    )
    renderGate({ route: playPathOf(FILE_ID) })
    await waitFor(() => expect(getMe).toHaveBeenCalled())
    expect(screen.getByText('Library')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull()
  })

  it('keeps a download playing while accounts cannot be reached', () => {
    renderGate({
      authConfig: { state: AUTH_CONFIG_STATES.unavailable },
      route: playPathOf(FILE_ID),
    })
    expect(screen.getByText('Library')).toBeInTheDocument()
  })

  it('shows the loading screen while the stored session is read', () => {
    getMe.mockImplementation(() => new Promise(() => undefined))
    renderGate()
    act(() => useAuthSession.setState({ status: AUTH_SESSION_STATUSES.booting, session: null }))
    expect(screen.queryByText('Library')).toBeNull()
  })

  it('shows the page for an approved account', async () => {
    getMe.mockResolvedValue(fakeAccount())
    renderGate()
    expect(await screen.findByText('Library')).toBeInTheDocument()
  })

  it('shows the page without asking for an account while accounts are off', () => {
    renderGate({ authConfig: { state: AUTH_CONFIG_STATES.off }, isSignedIn: false })
    expect(screen.getByText('Library')).toBeInTheDocument()
    expect(getMe).not.toHaveBeenCalled()
  })

  it('shows a panel, not the page, while accounts cannot be reached', async () => {
    const user = userEvent.setup()
    getAuthConfig.mockResolvedValue(readyConfig)
    getMe.mockResolvedValue(fakeAccount())
    renderGate({ authConfig: { state: AUTH_CONFIG_STATES.unavailable }, isSignedIn: false })

    expect(
      screen.getByRole('heading', { name: 'raven is temporarily unavailable' }),
    ).toBeInTheDocument()
    expect(
      screen.getByText('raven could not reach its accounts. Try again in a moment.'),
    ).toBeInTheDocument()
    expect(screen.queryByText('Library')).toBeNull()
    expect(getMe).not.toHaveBeenCalled()

    act(() => useAuthSession.setState({ session: SIGNED_IN }))
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('Library')).toBeInTheDocument()
    expect(getAuthConfig).toHaveBeenCalledTimes(1)
  })

  it('sends a signed out visitor to sign in, remembering where they were', async () => {
    renderGate({ isSignedIn: false })
    expect(await screen.findByTestId('where')).toHaveTextContent(
      '/sign-in?return_to=%2Flibraries%2F3%3Fx%3D1',
    )
    expect(getMe).not.toHaveBeenCalled()
  })

  it('sends a visitor whose session the server refuses to sign in', async () => {
    getMe.mockRejectedValue(
      refused({
        status: 401,
        reason: { reason: AUTH_REFUSALS.signedOut, message: 'Sign in to continue.' },
      }),
    )
    renderGate()
    expect(await screen.findByTestId('where')).toHaveTextContent('/sign-in?return_to=')
  })

  it('sends a pending account to the pending screen', async () => {
    getMe.mockResolvedValue(fakeAccount({ status: MEMBER_STATUSES.pending }))
    renderGate()
    expect(await screen.findByTestId('where')).toHaveTextContent(AUTH_ROUTES.pending)
  })

  it('sends an account with no membership yet to the pending screen', async () => {
    getMe.mockRejectedValue(
      refused({
        status: 403,
        reason: { reason: AUTH_REFUSALS.pending, message: 'Your account is awaiting approval.' },
      }),
    )
    renderGate()
    expect(await screen.findByTestId('where')).toHaveTextContent(AUTH_ROUTES.pending)
  })

  it('sends a removed account to the pending screen', async () => {
    getMe.mockRejectedValue(
      refused({
        status: 403,
        reason: { reason: AUTH_REFUSALS.revoked, message: 'Your access has been removed.' },
      }),
    )
    renderGate()
    expect(await screen.findByTestId('where')).toHaveTextContent(AUTH_ROUTES.pending)
  })

  it('offers to try again on a 503, without leaving the page or signing out', async () => {
    const user = userEvent.setup()
    getMe.mockRejectedValueOnce(
      refused({
        status: 503,
        reason: { reason: AUTH_REFUSALS.unavailable, message: 'Accounts are unavailable.' },
      }),
    )
    renderGate()

    expect(
      await screen.findByRole('heading', { name: 'Account access is temporarily unavailable' }),
    ).toBeInTheDocument()
    expect(screen.queryByTestId('where')).toBeNull()
    expect(useAuthSession.getState().session).not.toBeNull()

    getAuthConfig.mockResolvedValue(readyConfig)
    getMe.mockResolvedValue(fakeAccount())
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('Library')).toBeInTheDocument()
  })

  it('offers to try again when the network fails', async () => {
    getMe.mockRejectedValue(new TypeError('Failed to fetch'))
    renderGate()
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByTestId('where')).toBeNull())
    expect(screen.queryByRole('button', { name: /^Back to / })).toBeNull()
  })

  it('offers the way back home when another server fails to answer', async () => {
    useActiveServer.getState().choose({
      serverId: MELEYS_ID,
      origin: MELEYS_ORIGIN,
    })
    getMe.mockRejectedValue(new TypeError('Failed to fetch'))
    renderGate()
    await userEvent.click(
      await screen.findByRole('button', { name: `Back to ${window.location.host}` }),
    )
    expect(useActiveServer.getState().active).toBeNull()
  })

  it('goes to sign in after Sign out although the gate reads what the sign out empties', async () => {
    const user = userEvent.setup()
    getMe.mockResolvedValue(fakeAccount())
    getAuthConfig.mockImplementation(
      () => new Promise((resolve) => setTimeout(() => resolve(readyConfig), 30)),
    )
    const fake = fakeAuthClient({
      session: fakeSession(),
      calls: {
        signOut: async () => {
          fake.emit({ event: 'SIGNED_OUT', session: null })
          // Supabase answers after its listeners ran, long enough for the page to render.
          await new Promise((resolve) => setTimeout(resolve, 10))
          return { error: null }
        },
      },
    })
    useAuthSession.setState({ client: null, session: null, status: AUTH_SESSION_STATUSES.booting })
    useAuthSession
      .getState()
      .start({ config: readyConfig, createClient: async () => fake.client, page: SESSION_PAGE })
    const LeaveButton = () => {
      const client = useQueryClient()
      return <button onClick={() => signOut({ queryClient: client })}>Leave</button>
    }
    queryClient.setQueryData(KEY_PREFIXES.authConfig, readyConfig)
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/libraries/3']}>
          <Routes>
            <Route element={<AuthGate />}>
              <Route path="*" element={<LeaveButton />} />
            </Route>
            <Route path={AUTH_ROUTES.signIn} element={<Where />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    )

    await user.click(await screen.findByRole('button', { name: 'Leave' }))

    expect(await screen.findByTestId('where')).toHaveTextContent(AUTH_ROUTES.signIn)
  })
})

describe('AuthGate inside Raven with its server out of reach', () => {
  const renderOffline = (route: string) => {
    asDesktop()
    useServerReach.setState({ isOffline: true })
    return renderWithProviders({
      route,
      ui: (
        <Routes>
          <Route element={<AuthGate />}>
            <Route path="downloads" element={<p>Downloads page</p>} />
            <Route path="*" element={<p>Library</p>} />
          </Route>
        </Routes>
      ),
    })
  }

  it('opens a page that needs no server, as it is', () => {
    renderOffline(DESKTOP_PATHS.downloads)
    expect(screen.getByText('Downloads page')).toBeInTheDocument()
  })

  it('sends any other page to Downloads', () => {
    renderOffline('/libraries/3')
    expect(screen.getByText('Downloads page')).toBeInTheDocument()
    expect(screen.queryByText('Library')).toBeNull()
  })
})

describe('AuthGate in a browser that keeps downloads, with its server out of reach', () => {
  const renderOffline = async (route: string) => {
    const { engine } = await fakeEngine()
    asBrowserDownloads(engine)
    useServerReach.setState({ isOffline: true })
    return renderWithProviders({
      route,
      ui: (
        <Routes>
          <Route element={<AuthGate />}>
            <Route path={DESKTOP_PATHS.downloads} element={<p>Downloads page</p>} />
            <Route path={BROWSER_PLAY_PATH} element={<p>Download playing</p>} />
            <Route path={`${PAGE_PATHS.watch}/:id`} element={<p>Watch page</p>} />
            <Route path="*" element={<p>Library</p>} />
          </Route>
        </Routes>
      ),
    })
  }

  it('opens Downloads, a download playing and a watch page, which need no server', async () => {
    await renderOffline(DESKTOP_PATHS.downloads)
    expect(screen.getByText('Downloads page')).toBeInTheDocument()
    cleanup()
    await renderOffline(browserPlayPathOf(FILE_ID))
    expect(screen.getByText('Download playing')).toBeInTheDocument()
    cleanup()
    await renderOffline(watchPageOf(7))
    expect(screen.getByText('Watch page')).toBeInTheDocument()
  })

  it('sends any other page to Downloads, with no account read', async () => {
    await renderOffline('/libraries/3')
    expect(screen.getByText('Downloads page')).toBeInTheDocument()
  })
})

describe('AuthGate in a browser that keeps no downloads', () => {
  it('has no Downloads to open instead, so a server out of reach shows as itself', () => {
    useServerReach.setState({ isOffline: true })
    renderWithProviders({
      route: '/libraries/3',
      ui: (
        <Routes>
          <Route element={<AuthGate />}>
            <Route path="*" element={<p>Library</p>} />
          </Route>
        </Routes>
      ),
    })
    expect(screen.getByText('Library')).toBeInTheDocument()
  })
})
