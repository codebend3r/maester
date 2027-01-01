import { afterEach, describe, expect, it, mock } from 'bun:test'
import { act, cleanup, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { type Account, DEVICE_LINK_PATH } from '@raven/core'
import type { AuthClient } from '@/lib/authClient'
import { ravenQueries } from '@/lib/queries'
import { AccountSection } from '@/pages/SettingsPage/AccountSection'
import { AUTH_SESSION_STATUSES } from '@raven/ui/auth'
import { useAuthSession } from '@/stores/authSession'
import { ACCOUNT_ID, SIGNED_IN, fakeAccount, fakeAuthClient } from '@/test/authClient'
import { held } from '@/test/held'
import { renderWithProviders } from '@/test/render'

type SignOutResult = Awaited<ReturnType<AuthClient['signOut']>>

describe('AccountSection', () => {
  type RenderAccountProps = { account?: Account; signOut?: AuthClient['signOut'] }

  const renderAccount = ({
    account = fakeAccount({ email: 'jordan@example.com' }),
    signOut = async (): Promise<SignOutResult> => ({ error: null }),
  }: RenderAccountProps = {}) => {
    const rendered = renderWithProviders({ ui: <AccountSection />, account })
    act(() =>
      useAuthSession.setState({
        client: fakeAuthClient({ calls: { signOut } }).client,
        status: AUTH_SESSION_STATUSES.ready,
        session: SIGNED_IN,
      }),
    )
    rendered.client.setQueryData(ravenQueries.accountQuery(ACCOUNT_ID).queryKey, account)
    return rendered
  }

  afterEach(() => {
    cleanup()
    useAuthSession.setState({ client: null, session: null })
  })

  it("offers to sign a TV in, at the page that approves a TV's code", async () => {
    renderAccount()

    const link = await screen.findByRole('link', { name: 'Enter code' })
    expect(link).toHaveAttribute('href', DEVICE_LINK_PATH)
  })

  it('shows the signed in address, its scrobbling and the way out', async () => {
    renderAccount()

    expect(await screen.findByText('jordan@example.com')).toBeVisible()
    expect(
      screen.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent),
    ).toEqual(['Profile', 'Scrobbling', 'Sign-in'])
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeEnabled()
  })

  it('shows the same to the owner, and says so', async () => {
    renderAccount({ account: fakeAccount({ email: 'jordan@example.com', isOwner: true }) })

    expect(await screen.findByText('jordan@example.com')).toBeVisible()
    expect(screen.getByText('Owner')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeVisible()
  })

  it('keeps only the scrobbling on a server without accounts', () => {
    renderWithProviders({ ui: <AccountSection /> })

    expect(screen.getByRole('region', { name: 'Scrobbling' })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Profile' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Sign out' })).toBeNull()
  })

  it('signs out, and empties what the account left in the cache', async () => {
    const user = userEvent.setup()
    const signOut = mock(async (): Promise<SignOutResult> => {
      useAuthSession.setState({ session: null })
      return { error: null }
    })
    const { client } = renderAccount({ signOut })
    await screen.findByRole('button', { name: 'Sign out' })
    expect(client.getQueryData(ravenQueries.accountQuery(ACCOUNT_ID).queryKey)).toBeDefined()

    await user.click(screen.getByRole('button', { name: 'Sign out' }))

    await waitFor(() => expect(signOut).toHaveBeenCalledTimes(1))
    await waitFor(() =>
      expect(client.getQueryData(ravenQueries.accountQuery(ACCOUNT_ID).queryKey)).toBeUndefined(),
    )
  })

  it('is busy while the session ends', async () => {
    const user = userEvent.setup()
    const ending = held<SignOutResult>()
    const { client } = renderAccount({ signOut: () => ending.promise })

    await user.click(await screen.findByRole('button', { name: 'Sign out' }))

    expect(screen.getByRole('button', { name: 'Signing out' })).toBeDisabled()

    await act(async () => ending.answer({ error: null }))
    await waitFor(() =>
      expect(client.getQueryData(ravenQueries.accountQuery(ACCOUNT_ID).queryKey)).toBeUndefined(),
    )
  })

  it('says why signing out failed, and offers it again', async () => {
    const user = userEvent.setup()
    renderAccount({
      signOut: async () => {
        throw new Error('The network is down')
      },
    })

    await user.click(await screen.findByRole('button', { name: 'Sign out' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not sign out: The network is down',
    )
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeEnabled()
  })
})
