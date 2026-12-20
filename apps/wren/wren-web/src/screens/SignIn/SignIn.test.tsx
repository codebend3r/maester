import { afterEach, describe, expect, it, mock, spyOn } from 'bun:test'
import { AuthApiError, type AuthError, AuthRetryableFetchError } from '@supabase/supabase-js'
import {
  DEVICE_CLAIM_STATUSES,
  DEVICE_SIGN_IN_FUNCTION_PATH,
  DEVICE_SIGN_IN_RPCS,
} from '@raven/core'
import { DEVICE_SCAN_COPY } from '@raven/ui/headless'
import { SIGN_IN_COPY, STATUS_COPY, WREN_LOCKUP_COPY } from '@raven/wren'
import { QueryClient } from '@tanstack/react-query'
import { cleanup, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router-dom'
import { api } from '@/lib/api'
import type { AuthClient } from '@/lib/authClient'
import { queryClient } from '@/lib/queryClient'
import { WREN_ROUTES } from '@/routes'
import { SignIn } from '@/screens/SignIn/SignIn'
import { useAuthSession } from '@/stores/authSession'
import { fakeAuthClient, fakeSession, readyConfig } from '@/test/authClient'
import { servedByDesktop } from '@/test/desktopHost'
import { renderWithProviders, signedOut } from '@/test/render'
import { FORM_FACTORS, type FormFactor } from '@/theme/formFactor'

type SignInResult = Awaited<ReturnType<AuthClient['signInWithPassword']>>

type SetSessionResult = Awaited<ReturnType<AuthClient['setSession']>>

const signedInResult = (): SignInResult => {
  const session = fakeSession()
  return { data: { user: session.user, session }, error: null }
}

const refused = (error: AuthError): SignInResult => ({
  data: { user: null, session: null },
  error,
})

const HOME_MARK = 'Home is showing'

type ResetResult = Awaited<ReturnType<AuthClient['resetPasswordForEmail']>>

type RenderSignInProps = {
  // What Supabase answers a sign-in with.
  signInWithPassword?: AuthClient['signInWithPassword']
  // What Supabase answers a request for the reset email with.
  resetPasswordForEmail?: AuthClient['resetPasswordForEmail']
  // What Supabase answers the session a phone approved with.
  setSession?: AuthClient['setSession']
  formFactor?: FormFactor
}

// Sign-in on a server with accounts on and nobody signed in, beside a Home to land on.
const renderSignIn = ({
  signInWithPassword = async () => signedInResult(),
  resetPasswordForEmail = async (): Promise<ResetResult> => ({ data: {}, error: null }),
  setSession = async (): Promise<SetSessionResult> => {
    const session = fakeSession()
    return { data: { user: session.user, session }, error: null }
  },
  formFactor = FORM_FACTORS.phone,
}: RenderSignInProps = {}) => {
  const calls = mock(signInWithPassword)
  const resets = mock(resetPasswordForEmail)
  const sessions = mock(setSession)
  const { client: auth } = fakeAuthClient({
    calls: { signInWithPassword: calls, resetPasswordForEmail: resets, setSession: sessions },
  })
  // The sign-in reads the server's config from the page's own cache, as the api does.
  signedOut({ client: queryClient, auth })
  renderWithProviders({
    ui: (
      <Routes>
        <Route element={<SignIn />} path={WREN_ROUTES.signIn} />
        <Route element={<p>{HOME_MARK}</p>} path={WREN_ROUTES.home} />
      </Routes>
    ),
    route: WREN_ROUTES.signIn,
    formFactor,
    authConfig: null,
    client: new QueryClient(),
  })
  return { calls, resets, sessions }
}

const email = () => screen.getByLabelText(SIGN_IN_COPY.email)
const password = () => screen.getByLabelText(SIGN_IN_COPY.password)
const submit = () => screen.getByRole('button', { name: SIGN_IN_COPY.signIn })
const forgot = () => screen.getByRole('button', { name: SIGN_IN_COPY.forgot })

const fillIn = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.type(email(), 'listener@example.com')
  await user.type(password(), 'correct-horse')
}

describe('SignIn', () => {
  const getAuthConfig = spyOn(api, 'getAuthConfig')

  afterEach(() => {
    cleanup()
    getAuthConfig.mockReset()
  })

  it('asks for the raven account, email and password alone, under the mark on the narrow layout', () => {
    renderSignIn()

    expect(
      screen.getByRole('heading', { level: 1, name: SIGN_IN_COPY.welcome }),
    ).toBeInTheDocument()
    expect(screen.getByText(SIGN_IN_COPY.note)).toBeInTheDocument()
    expect(email()).toHaveAttribute('type', 'email')
    expect(email()).toHaveAttribute('autocomplete', 'email')
    expect(email()).toHaveAttribute('placeholder', SIGN_IN_COPY.emailPlaceholder)
    expect(password()).toHaveAttribute('type', 'password')
    expect(password()).toHaveAttribute('autocomplete', 'current-password')
    expect(screen.getAllByRole('textbox')).toHaveLength(1)
    expect(screen.getByText(STATUS_COPY.connected(STATUS_COPY.raven))).toBeInTheDocument()
    expect(screen.getByText(SIGN_IN_COPY.family)).toBeInTheDocument()
    expect(screen.queryByText(SIGN_IN_COPY.tagline)).toBeNull()
  })

  it("sets the form beside the brand's half on the wide layout, with its lockup and tagline", () => {
    renderSignIn({ formFactor: FORM_FACTORS.tablet })

    expect(screen.getByRole('heading', { level: 1, name: SIGN_IN_COPY.title })).toBeInTheDocument()
    expect(screen.getByText(SIGN_IN_COPY.tabletNote)).toBeInTheDocument()
    expect(screen.getByRole('img', { name: WREN_LOCKUP_COPY.name })).toBeInTheDocument()
    expect(screen.getByText(SIGN_IN_COPY.tagline)).toBeInTheDocument()
    expect(screen.queryByText(SIGN_IN_COPY.welcome)).toBeNull()
    expect(screen.queryByText(SIGN_IN_COPY.family)).toBeNull()
  })

  it('shows and hides the password', async () => {
    const user = userEvent.setup()
    renderSignIn()

    await user.click(screen.getByRole('button', { name: SIGN_IN_COPY.showPassword }))
    expect(password()).toHaveAttribute('type', 'text')
    await user.click(screen.getByRole('button', { name: SIGN_IN_COPY.hidePassword }))
    expect(password()).toHaveAttribute('type', 'password')
  })

  it('marks each field left empty under the banner, and asks Supabase nothing', async () => {
    const user = userEvent.setup()
    const { calls } = renderSignIn()

    await user.click(submit())

    expect(screen.getByRole('alert')).toHaveTextContent(SIGN_IN_COPY.badAccount)
    expect(email()).toHaveAccessibleDescription(SIGN_IN_COPY.enterEmail)
    expect(password()).toHaveAccessibleDescription(SIGN_IN_COPY.enterPassword)
    expect(email()).toBeInvalid()
    expect(calls).not.toHaveBeenCalled()

    await user.type(email(), 'listener@example.com')
    expect(screen.queryByText(SIGN_IN_COPY.enterEmail)).toBeNull()
    expect(screen.getByText(SIGN_IN_COPY.enterPassword)).toBeInTheDocument()
  })

  it('says a wrong email or password in the banner alone', async () => {
    const user = userEvent.setup()
    renderSignIn({
      signInWithPassword: async () =>
        refused(new AuthApiError('Invalid login credentials', 400, 'invalid_credentials')),
    })

    await fillIn(user)
    await user.click(submit())

    expect(await screen.findByRole('alert')).toHaveTextContent(SIGN_IN_COPY.wrongAccount)
    expect(email()).toBeValid()
    expect(screen.queryByText(HOME_MARK)).toBeNull()
  })

  it("says raven cannot be reached when Supabase does not answer, and the server's chip says so too", async () => {
    const user = userEvent.setup()
    renderSignIn({
      signInWithPassword: async () => refused(new AuthRetryableFetchError('Failed to fetch', 0)),
    })

    await fillIn(user)
    await user.click(submit())

    expect(await screen.findByRole('alert')).toHaveTextContent(SIGN_IN_COPY.unreachable)
    expect(screen.getByText(STATUS_COPY.unreachable(STATUS_COPY.raven))).toBeInTheDocument()
  })

  it("says raven cannot be reached when the server's word on accounts never comes", async () => {
    const user = userEvent.setup()
    renderSignIn()
    queryClient.clear()
    useAuthSession.setState(useAuthSession.getInitialState(), true)
    getAuthConfig.mockRejectedValue(new TypeError('Failed to fetch'))

    await fillIn(user)
    await user.click(submit())

    expect(await screen.findByRole('alert')).toHaveTextContent(SIGN_IN_COPY.unreachable)
  })

  it("keeps any other refusal in the service's own words", async () => {
    const user = userEvent.setup()
    renderSignIn({
      signInWithPassword: async () =>
        refused(new AuthApiError('Email not confirmed', 400, 'email_not_confirmed')),
    })

    await fillIn(user)
    await user.click(submit())

    expect(await screen.findByRole('alert')).toHaveTextContent('Email not confirmed')
  })

  it('signs in with the trimmed email on Enter, and lands on Home signed in', async () => {
    const user = userEvent.setup()
    const { calls } = renderSignIn()

    await user.type(email(), '  listener@example.com ')
    await user.type(password(), 'correct-horse{Enter}')

    expect(await screen.findByText(HOME_MARK)).toBeInTheDocument()
    expect(calls).toHaveBeenCalledWith({
      email: 'listener@example.com',
      password: 'correct-horse',
    })
    await waitFor(() =>
      expect(useAuthSession.getState().session?.userId ?? null).toBe(fakeSession().user.id),
    )
  })

  it('reads the config again for a sign-in pressed once raven is back in reach', async () => {
    const user = userEvent.setup()
    renderSignIn()
    queryClient.clear()
    getAuthConfig.mockResolvedValue(readyConfig)

    await fillIn(user)
    await user.click(submit())

    expect(await screen.findByText(HOME_MARK)).toBeInTheDocument()
  })

  describe('Forgot password?', () => {
    it("emails the typed address a link that opens Raven's web app, and says so", async () => {
      const user = userEvent.setup()
      const { calls, resets } = renderSignIn()

      await user.type(email(), '  listener@example.com ')
      await user.click(forgot())

      expect(await screen.findByRole('status')).toHaveTextContent(SIGN_IN_COPY.resetSent)
      expect(resets).toHaveBeenCalledWith('listener@example.com', {
        redirectTo: `${readyConfig.webUrl}/auth/confirm`,
      })
      expect(calls).not.toHaveBeenCalled()
    })

    it('marks the email field and sends nothing when no address was typed', async () => {
      const user = userEvent.setup()
      const { resets } = renderSignIn()

      await user.click(forgot())

      expect(screen.getByText(SIGN_IN_COPY.enterEmail)).toBeInTheDocument()
      expect(screen.queryByText(SIGN_IN_COPY.enterPassword)).toBeNull()
      expect(resets).not.toHaveBeenCalled()
    })

    it('says when it was asked too soon', async () => {
      const user = userEvent.setup()
      renderSignIn({
        resetPasswordForEmail: async () => ({
          data: null,
          error: new AuthApiError('Too many', 429, 'over_email_send_rate_limit'),
        }),
      })

      await user.type(email(), 'listener@example.com')
      await user.click(forgot())

      expect(await screen.findByRole('alert')).toHaveTextContent(SIGN_IN_COPY.resetRateLimited)
    })

    it("says Raven can't be reached when nothing answers", async () => {
      const user = userEvent.setup()
      renderSignIn({
        resetPasswordForEmail: async () => ({
          data: null,
          error: new AuthRetryableFetchError('Failed to fetch', 0),
        }),
      })

      await user.type(email(), 'listener@example.com')
      await user.click(forgot())

      expect(await screen.findByRole('alert')).toHaveTextContent(SIGN_IN_COPY.unreachable)
    })

    it('says one thing at a time: a sign-in error takes the place of the reset notice', async () => {
      const user = userEvent.setup()
      renderSignIn({
        signInWithPassword: async () =>
          refused(new AuthApiError('Invalid login credentials', 400, 'invalid_credentials')),
      })

      await fillIn(user)
      await user.click(forgot())
      await screen.findByRole('status')
      await user.click(submit())

      expect(await screen.findByRole('alert')).toHaveTextContent(SIGN_IN_COPY.wrongAccount)
      expect(screen.queryByRole('status')).toBeNull()
    })
  })

  describe('Wren for Mac', () => {
    const untag = { run: () => {} }
    const network = spyOn(globalThis, 'fetch')

    afterEach(() => {
      untag.run()
      network.mockReset()
    })

    const APPROVED = {
      accessToken: 'phone-access',
      refreshToken: 'phone-refresh',
      expiresIn: 3600,
      userId: fakeSession().user.id,
      email: 'listener@example.com',
    }

    type ProjectProps = { claim: () => Response }

    // The Supabase project's two answers: a code started, and what the claim says of it.
    const answerProject = ({ claim }: ProjectProps) =>
      network.mockImplementation(
        Object.assign(
          async (input: RequestInfo | URL) => {
            const url = String(input)
            if (url.includes(DEVICE_SIGN_IN_RPCS.start)) {
              return Response.json([
                { device_code: 'secret', user_code: 'BCDFGHJK', expires_in: 600, poll_interval: 0 },
              ])
            }
            if (url.includes(DEVICE_SIGN_IN_FUNCTION_PATH)) return claim()
            throw new Error(`The test did not expect ${url}`)
          },
          { preconnect: () => undefined },
        ),
      )

    it("shows a code a phone scans in the mark's place, and signs in once a phone approves it", async () => {
      untag.run = servedByDesktop()
      getAuthConfig.mockResolvedValue(readyConfig)
      const answers = { asked: 0 }
      answerProject({
        claim: () => {
          answers.asked += 1
          return answers.asked < 2
            ? Response.json({ status: DEVICE_CLAIM_STATUSES.pending })
            : Response.json({ status: DEVICE_CLAIM_STATUSES.approved, session: APPROVED })
        },
      })
      const { sessions } = renderSignIn({ formFactor: FORM_FACTORS.tablet })

      expect(await screen.findByRole('img', { name: DEVICE_SCAN_COPY.qrLabel })).toBeInTheDocument()
      expect(screen.getByText(SIGN_IN_COPY.macScanNote)).toBeInTheDocument()
      expect(screen.getByText('BCDF-GHJK')).toBeInTheDocument()

      expect(await screen.findByText(HOME_MARK)).toBeInTheDocument()
      expect(sessions).toHaveBeenCalledWith({
        access_token: APPROVED.accessToken,
        refresh_token: APPROVED.refreshToken,
      })
    })

    it('offers a new code once the last one was spent without signing in', async () => {
      untag.run = servedByDesktop()
      getAuthConfig.mockResolvedValue(readyConfig)
      // The first watch's three codes are spent; the new one waits.
      const answers = { asked: 0 }
      answerProject({
        claim: () => {
          answers.asked += 1
          return Response.json({
            status: answers.asked <= 3 ? DEVICE_CLAIM_STATUSES.gone : DEVICE_CLAIM_STATUSES.pending,
          })
        },
      })
      const user = userEvent.setup()
      renderSignIn({ formFactor: FORM_FACTORS.tablet })

      const renew = await screen.findByRole('button', { name: DEVICE_SCAN_COPY.renew })
      expect(screen.getByText(DEVICE_SCAN_COPY.expired)).toBeInTheDocument()
      await user.click(renew)

      expect(await screen.findByText('BCDF-GHJK')).toBeInTheDocument()
    })

    it('shows no code in a browser, and asks the project nothing', async () => {
      getAuthConfig.mockResolvedValue(readyConfig)
      renderSignIn({ formFactor: FORM_FACTORS.tablet })

      expect(screen.getByRole('img', { name: WREN_LOCKUP_COPY.name })).toBeInTheDocument()
      expect(screen.queryByRole('img', { name: DEVICE_SCAN_COPY.qrLabel })).toBeNull()
      expect(network).not.toHaveBeenCalled()
    })
  })
})
