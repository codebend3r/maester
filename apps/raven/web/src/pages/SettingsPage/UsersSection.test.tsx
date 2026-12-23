import { afterEach, beforeEach, describe, expect, it, mock, spyOn } from 'bun:test'
import { AuthApiError } from '@supabase/supabase-js'
import { act, cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { type Account, ApiError, AUTH_REFUSALS, MEMBER_STATUSES } from '@raven/core'
import { api } from '@/lib/api'
import { type AuthClient } from '@/lib/authClient'
import { ravenQueries } from '@/lib/queries'
import { UsersSection } from '@/pages/SettingsPage/UsersSection'
import { useAuthSession } from '@/stores/authSession'
import { fakeAccount, fakeAuthClient } from '@/test/authClient'
import { held } from '@/test/held'
import { renderWithProviders } from '@/test/render'

const OWNER = fakeAccount({ email: 'owner@example.com', isOwner: true })
const WAITING_PAT = fakeAccount({
  id: '1d5b9c1e-6f55-4c53-8d51-0a8d2f6f0a01',
  email: 'pat@example.com',
  status: MEMBER_STATUSES.pending,
})
const WAITING_SAM = fakeAccount({
  id: '1d5b9c1e-6f55-4c53-8d51-0a8d2f6f0a02',
  email: 'sam@example.com',
  status: MEMBER_STATUSES.pending,
})
const MEMBER_LEE = fakeAccount({
  id: '1d5b9c1e-6f55-4c53-8d51-0a8d2f6f0a03',
  email: 'lee@example.com',
})
const GONE_KAI = fakeAccount({
  id: '1d5b9c1e-6f55-4c53-8d51-0a8d2f6f0a04',
  email: 'kai@example.com',
  status: MEMBER_STATUSES.revoked,
})
const HELD_ROBIN = fakeAccount({
  id: '1d5b9c1e-6f55-4c53-8d51-0a8d2f6f0a05',
  email: 'robin@example.com',
  status: MEMBER_STATUSES.suspended,
})
const EVERYONE = [OWNER, WAITING_PAT, WAITING_SAM, MEMBER_LEE, GONE_KAI, HELD_ROBIN]

type ResetResult = Awaited<ReturnType<AuthClient['resetPasswordForEmail']>>

type RefusedProps = { reason: (typeof AUTH_REFUSALS)[keyof typeof AUTH_REFUSALS] }

const refused = ({ reason }: RefusedProps) =>
  new ApiError({ status: 403, message: 'Refused', refusal: { reason, message: 'Refused' } })

const tab = (name: RegExp) => screen.getByRole('tab', { name })
const rowOf = (email: string) => {
  const row = within(screen.getByRole('tabpanel'))
    .getAllByRole('listitem')
    .find((each) => within(each).queryByText(email) !== null)
  if (!row) throw new Error(`No row for ${email}`)
  return row
}
const emailsShown = () =>
  within(screen.getByRole('tabpanel'))
    .queryAllByRole('listitem')
    .map((row) => within(row).getByText(/@example\.com$/).textContent)

describe('UsersSection', () => {
  const listMembers = spyOn(api, 'listMembers')
  const setMemberStatus = spyOn(api, 'setMemberStatus')
  const server: { members: Account[] } = { members: EVERYONE }

  const rendered: { client: ReturnType<typeof renderWithProviders>['client'] | null } = {
    client: null,
  }

  const renderUsers = () => {
    const view = renderWithProviders({ ui: <UsersSection userId={OWNER.id} /> })
    rendered.client = view.client
    return view
  }

  const resetPasswordForEmail = mock<AuthClient['resetPasswordForEmail']>()

  beforeEach(() => {
    resetPasswordForEmail.mockReset()
    resetPasswordForEmail.mockResolvedValue({ data: {}, error: null })
    useAuthSession.setState({ client: fakeAuthClient({ calls: { resetPasswordForEmail } }).client })
    server.members = EVERYONE
    listMembers.mockImplementation(async () => server.members)
    setMemberStatus.mockImplementation(async ({ id, change }) => {
      const current = server.members.find((member) => member.id === id) ?? OWNER
      const changed = { ...current, status: change.status }
      server.members = server.members.map((member) => (member.id === id ? changed : member))
      return changed
    })
  })

  afterEach(async () => {
    const client = rendered.client
    rendered.client = null
    // A change ends with a refetch of the list; let it land inside act() instead of after the test.
    await waitFor(() => expect((client?.isFetching() ?? 0) + (client?.isMutating() ?? 0)).toBe(0))
    cleanup()
    useAuthSession.setState({ client: null })
    listMembers.mockReset()
    setMemberStatus.mockReset()
  })

  describe('who sees it', () => {
    it('is shown to the owner under a Users heading', async () => {
      renderUsers()

      expect(await screen.findByRole('heading', { level: 2, name: 'Users' })).toBeVisible()
    })

    it('goes away when the server says the account is not the owner', async () => {
      listMembers.mockRejectedValue(refused({ reason: AUTH_REFUSALS.notOwner }))
      renderUsers()

      await waitFor(() => expect(listMembers).toHaveBeenCalled())
      await waitFor(() => expect(screen.queryByRole('heading', { name: 'Users' })).toBeNull())
    })

    it('says why the list could not be read, and keeps the section, for any other failure', async () => {
      listMembers.mockRejectedValue(new Error('The server did not answer'))
      renderUsers()

      expect(await screen.findByRole('alert')).toHaveTextContent('The server did not answer')
      expect(screen.getByRole('heading', { name: 'Users' })).toBeVisible()
    })

    it('keeps the list under the owner who asked for it', async () => {
      const { client } = renderUsers()

      await screen.findByRole('tablist')
      const cached: unknown = client.getQueryData(ravenQueries.membersQuery(OWNER.id).queryKey)
      expect(cached).toEqual(EVERYONE)
    })
  })

  describe('the tabs', () => {
    it('has Pending, Approved, Removed and Suspended, with Pending first and chosen', async () => {
      renderUsers()

      const tabs = await screen.findAllByRole('tab')
      expect(tabs.map((each) => each.textContent?.replace(/\d+$/, ''))).toEqual([
        'Pending',
        'Approved',
        'Removed',
        'Suspended',
      ])
      expect(tab(/^Pending/)).toHaveAttribute('aria-selected', 'true')
      expect(tab(/^Approved/)).toHaveAttribute('aria-selected', 'false')
      expect(screen.getByRole('tablist', { name: 'Accounts' })).toBeVisible()
    })

    it('counts each tab', async () => {
      renderUsers()

      await screen.findByRole('tablist')
      expect(within(tab(/^Pending/)).getByText('2')).toBeVisible()
      expect(within(tab(/^Approved/)).getByText('2')).toBeVisible()
      expect(within(tab(/^Removed/)).getByText('1')).toBeVisible()
      expect(within(tab(/^Suspended/)).getByText('1')).toBeVisible()
    })

    it('lists the pending accounts first, then the approved, then the removed', async () => {
      const user = userEvent.setup()
      renderUsers()

      await screen.findByRole('tablist')
      expect(emailsShown()).toEqual(['pat@example.com', 'sam@example.com'])
      await user.click(tab(/^Approved/))
      expect(emailsShown()).toEqual(['owner@example.com', 'lee@example.com'])
      await user.click(tab(/^Removed/))
      expect(emailsShown()).toEqual(['kai@example.com'])
      await user.click(tab(/^Suspended/))
      expect(emailsShown()).toEqual(['robin@example.com'])
    })

    it('ties the panel to the tab that names it', async () => {
      const user = userEvent.setup()
      renderUsers()

      await screen.findByRole('tablist')
      expect(screen.getByRole('tabpanel')).toHaveAccessibleName(/^Pending/)
      await user.click(tab(/^Removed/))
      expect(screen.getByRole('tabpanel')).toHaveAccessibleName(/^Removed/)
    })

    it('moves between tabs with the arrow keys, and only the chosen one is in the tab order', async () => {
      const user = userEvent.setup()
      renderUsers()

      await screen.findByRole('tablist')
      expect(tab(/^Approved/)).toHaveAttribute('tabindex', '-1')
      tab(/^Pending/).focus()
      await user.keyboard('{ArrowRight}')
      expect(tab(/^Approved/)).toHaveFocus()
      expect(tab(/^Approved/)).toHaveAttribute('aria-selected', 'true')
      await user.keyboard('{ArrowLeft}{ArrowLeft}')
      expect(tab(/^Suspended/)).toHaveFocus()
      expect(emailsShown()).toEqual(['robin@example.com'])
    })

    it('says so when a tab has nobody', async () => {
      const user = userEvent.setup()
      server.members = [OWNER]
      renderUsers()

      await screen.findByRole('tablist')
      expect(screen.getByText('No one is waiting for approval.')).toBeVisible()
      await user.click(tab(/^Removed/))
      expect(screen.getByText('No one has been removed.')).toBeVisible()
      await user.click(tab(/^Approved/))
      expect(screen.queryByText(/^No one/)).toBeNull()
    })
  })

  describe('what each row offers', () => {
    it('lets a pending account be approved or removed', async () => {
      renderUsers()

      await screen.findByRole('tablist')
      const row = within(rowOf('pat@example.com'))
      expect(row.getByRole('button', { name: /^Approve/ })).toBeEnabled()
      expect(row.getByRole('button', { name: /^Remove access/ })).toBeEnabled()
    })

    it('lets an approved account be removed, and not approved again', async () => {
      const user = userEvent.setup()
      renderUsers()

      await user.click(await screen.findByRole('tab', { name: /^Approved/ }))
      const row = within(rowOf('lee@example.com'))
      expect(row.getByRole('button', { name: /^Remove access/ })).toBeEnabled()
      expect(row.queryByRole('button', { name: /^Approve/ })).toBeNull()
    })

    it('lets a removed account be approved again, and not removed twice', async () => {
      const user = userEvent.setup()
      renderUsers()

      await user.click(await screen.findByRole('tab', { name: /^Removed/ }))
      const row = within(rowOf('kai@example.com'))
      expect(row.getByRole('button', { name: /^Approve/ })).toBeEnabled()
      expect(row.queryByRole('button', { name: /^Remove access/ })).toBeNull()
    })

    it('lets a suspended account have its access restored, or be removed', async () => {
      const user = userEvent.setup()
      renderUsers()

      await user.click(await screen.findByRole('tab', { name: /^Suspended/ }))
      const row = within(rowOf('robin@example.com'))
      expect(row.getByText('Suspended')).toBeVisible()
      expect(
        row.getByRole('button', { name: 'Restore access for robin@example.com' }),
      ).toBeEnabled()
      expect(row.getByRole('button', { name: 'Remove access for robin@example.com' })).toBeEnabled()
      expect(row.queryByRole('button', { name: /^Approve/ })).toBeNull()
    })

    it('says when each account signed up, the owner too', async () => {
      const user = userEvent.setup()
      server.members = EVERYONE.map((member) => ({
        ...member,
        signedUpAt: '2026-11-28T14:04:00+00:00',
      }))
      renderUsers()

      await user.click(await screen.findByRole('tab', { name: /^Approved/ }))
      const owner = within(rowOf('owner@example.com')).getByText(/^Signed up Nov 2[78], 2026, /)
      expect(owner).toHaveAttribute('datetime', '2026-11-28T14:04:00+00:00')
      expect(within(rowOf('lee@example.com')).getByText(/^Signed up /)).toBeVisible()
    })

    it('says nothing of a sign-up an older server does not send', async () => {
      renderUsers()

      await screen.findByRole('tablist')
      expect(within(rowOf('pat@example.com')).queryByText(/^Signed up /)).toBeNull()
    })

    it("gives the owner's own row no buttons, and says whose it is", async () => {
      const user = userEvent.setup()
      renderUsers()

      await user.click(await screen.findByRole('tab', { name: /^Approved/ }))
      const row = within(rowOf('owner@example.com'))
      expect(row.queryByRole('button')).toBeNull()
      expect(row.getByText('Owner')).toBeVisible()
    })

    it('names the account in each button, so a screen reader can tell the rows apart', async () => {
      renderUsers()

      await screen.findByRole('tablist')
      expect(screen.getByRole('button', { name: 'Approve pat@example.com' })).toBeVisible()
      expect(
        screen.getByRole('button', { name: 'Remove access for sam@example.com' }),
      ).toBeVisible()
    })
  })

  describe('Send password reset', () => {
    const resetButton = (email: string) =>
      screen.getByRole('button', { name: `Send a password reset email to ${email}` })

    it('is offered to every account that can still sign in, and not to a removed one', async () => {
      const user = userEvent.setup()
      renderUsers()

      await screen.findByRole('tablist')
      expect(resetButton('pat@example.com')).toBeEnabled()
      await user.click(tab(/^Approved/))
      expect(resetButton('lee@example.com')).toBeEnabled()
      await user.click(tab(/^Suspended/))
      expect(resetButton('robin@example.com')).toBeEnabled()
      await user.click(tab(/^Removed/))
      expect(screen.queryByRole('button', { name: /^Send a password reset/ })).toBeNull()
    })

    it('emails the account the reset link, says so, and changes no access', async () => {
      const user = userEvent.setup()
      renderUsers()

      await screen.findByRole('tablist')
      await user.click(resetButton('pat@example.com'))

      expect(
        await screen.findByText(
          'A link to choose a new password is on its way to pat@example.com.',
        ),
      ).toBeVisible()
      expect(resetPasswordForEmail).toHaveBeenCalledWith('pat@example.com', {
        redirectTo: `${window.location.origin}/auth/confirm`,
      })
      expect(setMemberStatus).not.toHaveBeenCalled()
      expect(emailsShown()).toEqual(['pat@example.com', 'sam@example.com'])
    })

    it('sends one at a time: every row waits while one is on its way', async () => {
      const user = userEvent.setup()
      const sending = held<ResetResult>()
      resetPasswordForEmail.mockImplementation(() => sending.promise)
      renderUsers()

      await screen.findByRole('tablist')
      await user.click(resetButton('pat@example.com'))

      expect(resetButton('pat@example.com')).toBeDisabled()
      expect(resetButton('sam@example.com')).toBeDisabled()
      await act(async () => sending.answer({ data: {}, error: null }))
      // Not `toBeEnabled`: its message for the first, failing look prints the whole row, seconds of a slow runner's time.
      await waitFor(() =>
        expect(resetButton('sam@example.com').hasAttribute('disabled')).toBe(false),
      )
    })

    it('says when the account was sent an email a moment ago', async () => {
      const user = userEvent.setup()
      resetPasswordForEmail.mockResolvedValue({
        data: null,
        error: new AuthApiError('Too many', 429, 'over_email_send_rate_limit'),
      })
      renderUsers()

      await screen.findByRole('tablist')
      await user.click(resetButton('pat@example.com'))

      expect(await screen.findByRole('alert')).toHaveTextContent(
        'pat@example.com was sent an email a moment ago. Wait a minute before sending another.',
      )
    })

    it('says when the email could not be sent, since the owner knows the account is there', async () => {
      const user = userEvent.setup()
      resetPasswordForEmail.mockRejectedValue(new TypeError('Failed to fetch'))
      renderUsers()

      await screen.findByRole('tablist')
      await user.click(resetButton('pat@example.com'))

      expect(await screen.findByRole('alert')).toHaveTextContent(
        'Could not send pat@example.com a password reset. Check your connection and try again.',
      )
    })
  })

  describe('Approve', () => {
    it('moves the account to Approved and reads the list again', async () => {
      const user = userEvent.setup()
      renderUsers()

      await user.click(await screen.findByRole('button', { name: 'Approve pat@example.com' }))

      await waitFor(() => expect(emailsShown()).toEqual(['sam@example.com']))
      expect(setMemberStatus).toHaveBeenCalledWith({
        id: WAITING_PAT.id,
        change: { status: MEMBER_STATUSES.approved },
      })
      expect(listMembers).toHaveBeenCalledTimes(2)
      expect(within(tab(/^Pending/)).getByText('1')).toBeVisible()
      expect(within(tab(/^Approved/)).getByText('3')).toBeVisible()
      await user.click(tab(/^Approved/))
      expect(emailsShown()).toContain('pat@example.com')
    })

    it('brings a removed account back without asking first', async () => {
      const user = userEvent.setup()
      renderUsers()

      await user.click(await screen.findByRole('tab', { name: /^Removed/ }))
      await user.click(screen.getByRole('button', { name: 'Approve kai@example.com' }))

      await waitFor(() => expect(screen.getByText('No one has been removed.')).toBeVisible())
      expect(setMemberStatus).toHaveBeenCalledWith({
        id: GONE_KAI.id,
        change: { status: MEMBER_STATUSES.approved },
      })
    })

    it('moves the row before the server answers, leaving the other rows usable', async () => {
      const user = userEvent.setup()
      const change = held<Account>()
      setMemberStatus.mockImplementation(() => change.promise)
      renderUsers()

      await user.click(await screen.findByRole('button', { name: 'Approve pat@example.com' }))

      await waitFor(() => expect(emailsShown()).toEqual(['sam@example.com']))
      expect(screen.getByRole('button', { name: 'Approve sam@example.com' })).toBeEnabled()

      await act(async () => change.answer({ ...WAITING_PAT, status: MEMBER_STATUSES.approved }))
      await waitFor(() => expect(listMembers).toHaveBeenCalledTimes(2))
    })

    it('says what went wrong, and keeps the row where it was', async () => {
      const user = userEvent.setup()
      setMemberStatus.mockRejectedValue(new Error('Supabase did not answer'))
      renderUsers()

      await user.click(await screen.findByRole('button', { name: 'Approve pat@example.com' }))

      expect(await screen.findByRole('alert')).toHaveTextContent(
        'Could not change access: Supabase did not answer',
      )
      expect(emailsShown()).toEqual(['pat@example.com', 'sam@example.com'])
      expect(screen.getByRole('button', { name: 'Approve pat@example.com' })).toBeEnabled()
    })

    it('drops the message once a later change works', async () => {
      const user = userEvent.setup()
      setMemberStatus.mockRejectedValueOnce(new Error('Supabase did not answer'))
      renderUsers()

      await user.click(await screen.findByRole('button', { name: 'Approve pat@example.com' }))
      await screen.findByRole('alert')
      await user.click(screen.getByRole('button', { name: 'Approve pat@example.com' }))

      await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
    })
  })

  describe('Remove access', () => {
    type AskAboutSamProps = { user: ReturnType<typeof userEvent.setup> }

    const askAboutSam = async ({ user }: AskAboutSamProps) => {
      await user.click(
        await screen.findByRole('button', { name: 'Remove access for sam@example.com' }),
      )
    }

    it('asks first, in a dialog naming the account, and changes nothing until a choice is made', async () => {
      const user = userEvent.setup()
      renderUsers()

      await askAboutSam({ user })

      const dialog = within(
        screen.getByRole('dialog', { name: 'Remove access for sam@example.com?' }),
      )
      expect(
        dialog.getByRole('button', { name: 'Yes, remove access for sam@example.com' }),
      ).toBeVisible()
      expect(dialog.getByRole('button', { name: 'Suspend sam@example.com' })).toBeVisible()
      expect(dialog.getByRole('button', { name: 'Cancel removing sam@example.com' })).toBeVisible()
      expect(setMemberStatus).not.toHaveBeenCalled()
    })

    it('moves focus to Cancel, and puts it back on Remove access when cancelled', async () => {
      const user = userEvent.setup()
      renderUsers()

      await askAboutSam({ user })
      const cancel = screen.getByRole('button', { name: 'Cancel removing sam@example.com' })
      expect(cancel).toHaveFocus()
      await user.click(cancel)

      expect(setMemberStatus).not.toHaveBeenCalled()
      expect(screen.queryByRole('dialog')).toBeNull()
      expect(
        screen.getByRole('button', { name: 'Remove access for sam@example.com' }),
      ).toHaveFocus()
    })

    it('closes on Escape and changes nothing', async () => {
      const user = userEvent.setup()
      renderUsers()

      await askAboutSam({ user })
      await user.keyboard('{Escape}')

      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
      expect(setMemberStatus).not.toHaveBeenCalled()
    })

    it('removes the account once confirmed, and moves it to Removed', async () => {
      const user = userEvent.setup()
      renderUsers()

      await askAboutSam({ user })
      await user.click(
        screen.getByRole('button', { name: 'Yes, remove access for sam@example.com' }),
      )

      await waitFor(() => expect(emailsShown()).toEqual(['pat@example.com']))
      expect(screen.queryByRole('dialog')).toBeNull()
      expect(setMemberStatus).toHaveBeenCalledWith({
        id: WAITING_SAM.id,
        change: { status: MEMBER_STATUSES.revoked },
      })
      await user.click(tab(/^Removed/))
      expect(emailsShown()).toEqual(['sam@example.com', 'kai@example.com'])
    })

    it('suspends the account instead when asked, and moves it to Suspended', async () => {
      const user = userEvent.setup()
      renderUsers()

      await user.click(await screen.findByRole('tab', { name: /^Approved/ }))
      await user.click(screen.getByRole('button', { name: 'Remove access for lee@example.com' }))
      await user.click(screen.getByRole('button', { name: 'Suspend lee@example.com' }))

      await waitFor(() => expect(emailsShown()).toEqual(['owner@example.com']))
      expect(setMemberStatus).toHaveBeenCalledWith({
        id: MEMBER_LEE.id,
        change: { status: MEMBER_STATUSES.suspended },
      })
      await user.click(tab(/^Suspended/))
      expect(emailsShown()).toEqual(['lee@example.com', 'robin@example.com'])
    })

    it('offers a suspended account only removal, and restores it without asking', async () => {
      const user = userEvent.setup()
      renderUsers()

      await user.click(await screen.findByRole('tab', { name: /^Suspended/ }))
      await user.click(screen.getByRole('button', { name: 'Remove access for robin@example.com' }))
      const dialog = within(screen.getByRole('dialog'))
      expect(dialog.queryByRole('button', { name: /^Suspend/ })).toBeNull()
      await user.click(dialog.getByRole('button', { name: 'Cancel removing robin@example.com' }))
      await user.click(screen.getByRole('button', { name: 'Restore access for robin@example.com' }))

      await waitFor(() => expect(screen.getByText('No one is suspended.')).toBeVisible())
      expect(setMemberStatus).toHaveBeenCalledWith({
        id: HELD_ROBIN.id,
        change: { status: MEMBER_STATUSES.approved },
      })
    })

    it('says what went wrong when the removal fails, and asks no more', async () => {
      const user = userEvent.setup()
      setMemberStatus.mockRejectedValue(new Error('Supabase did not answer'))
      renderUsers()

      await askAboutSam({ user })
      await user.click(
        screen.getByRole('button', { name: 'Yes, remove access for sam@example.com' }),
      )

      expect(await screen.findByRole('alert')).toHaveTextContent('Supabase did not answer')
      expect(emailsShown()).toEqual(['pat@example.com', 'sam@example.com'])
      expect(screen.queryByRole('dialog')).toBeNull()
      expect(
        screen.getByRole('button', { name: 'Remove access for sam@example.com' }),
      ).toBeEnabled()
    })
  })
})
