import { afterEach, beforeEach, describe, expect, it, mock, spyOn } from 'bun:test'
import { AuthApiError } from '@supabase/supabase-js'
import { act, cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { type Account, ApiError, AUTH_REFUSALS, MEMBER_STATUSES } from '@raven/core'
import { api } from '@/lib/api'
import { type AuthClient } from '@/lib/authClient'
import { AUTH_ERRORS } from '@/lib/authErrors'
import { ravenQueries } from '@/lib/queries'
import { MembersGroups } from '@/pages/SettingsPage/MembersGroups'
import { useAuthSession } from '@/stores/authSession'
import { fakeAccount, fakeAuthClient } from '@/test/authClient'
import { held } from '@/test/held'
import { renderWithProviders } from '@/test/render'
import { pickAction, settingGroup } from '@/test/settingRows'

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

const WAITING = 'Waiting for approval'
const APPROVED = 'Approved'
const NO_ACCESS = 'No access'

const rowOf = (email: string) => {
  const row = screen
    .getAllByRole('listitem')
    .find((each) => within(each).queryByText(email) !== null)
  if (!row) throw new Error(`No row for ${email}`)
  return row
}

// The addresses a group lists, in their order.
const emailsIn = (group: string) =>
  within(settingGroup(group))
    .queryAllByRole('listitem')
    .map((row) => within(row).getByText(/@example\.com$/).textContent)

const menuOf = (email: string) => `More for ${email}`

const reset = (email: string) => pickAction({ menu: menuOf(email), action: 'Send password reset' })

const askToRemove = (email: string) => pickAction({ menu: menuOf(email), action: 'Remove access' })

describe('MembersGroups', () => {
  const listMembers = spyOn(api, 'listMembers')
  const setMemberStatus = spyOn(api, 'setMemberStatus')
  const getRequestLimits = spyOn(api, 'getRequestLimits')
  const setRequestLimit = spyOn(api, 'setRequestLimit')
  const server: { members: Account[] } = { members: EVERYONE }

  const rendered: { client: ReturnType<typeof renderWithProviders>['client'] | null } = {
    client: null,
  }

  const renderUsers = () => {
    const view = renderWithProviders({ ui: <MembersGroups userId={OWNER.id} /> })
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
    getRequestLimits.mockImplementation(async () => ({ defaultLimit: 10, limits: [] }))
    setRequestLimit.mockImplementation(async ({ account, dailyLimit }) => ({
      defaultLimit: 10,
      limits: dailyLimit === null ? [] : [{ accountId: account, dailyLimit }],
    }))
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
    getRequestLimits.mockReset()
    setRequestLimit.mockReset()
  })

  describe('who sees it', () => {
    it('goes away when the server says the account is not the owner', async () => {
      listMembers.mockRejectedValue(refused({ reason: AUTH_REFUSALS.notOwner }))
      renderUsers()

      await waitFor(() => expect(listMembers).toHaveBeenCalled())
      await waitFor(() => expect(screen.queryByRole('region')).toBeNull())
    })

    it('says why the list could not be read, for any other failure', async () => {
      listMembers.mockRejectedValue(new Error('The server did not answer'))
      renderUsers()

      expect(await screen.findByRole('alert')).toHaveTextContent('The server did not answer')
    })

    it('keeps the list under the owner who asked for it', async () => {
      const { client } = renderUsers()

      await screen.findByText('pat@example.com')
      const cached: unknown = client.getQueryData(ravenQueries.membersQuery(OWNER.id).queryKey)
      expect(cached).toEqual(EVERYONE)
    })
  })

  describe('the groups', () => {
    it('lists who waits, then who is in, then who is out, suspended or removed', async () => {
      renderUsers()

      await screen.findByText('pat@example.com')
      expect(
        screen.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent),
      ).toEqual([WAITING, APPROVED, NO_ACCESS])
      expect(emailsIn(WAITING)).toEqual(['pat@example.com', 'sam@example.com'])
      expect(emailsIn(APPROVED)).toEqual(['owner@example.com', 'lee@example.com'])
      expect(emailsIn(NO_ACCESS)).toEqual(['kai@example.com', 'robin@example.com'])
    })

    it('says so when a group has nobody', async () => {
      server.members = [OWNER]
      renderUsers()

      expect(await screen.findByText('No one is waiting for approval.')).toBeVisible()
      expect(screen.getByText('No one is suspended or removed.')).toBeVisible()
      expect(within(settingGroup(APPROVED)).queryByText(/^No one/)).toBeNull()
    })
  })

  describe('the daily request budget', () => {
    it('is set for a member who was let in, and given back to the default', async () => {
      renderUsers()

      await screen.findByText('lee@example.com')
      const row = within(rowOf('lee@example.com'))
      await userEvent.type(row.getByLabelText('lee@example.com: requests a day'), '25')
      await userEvent.click(row.getByRole('button', { name: 'Save' }))
      expect(setRequestLimit).toHaveBeenLastCalledWith({ account: MEMBER_LEE.id, dailyLimit: 25 })
      await userEvent.click(await row.findByRole('button', { name: 'Use default' }))
      expect(setRequestLimit).toHaveBeenLastCalledWith({ account: MEMBER_LEE.id, dailyLimit: null })
    })

    it('is on no other row', async () => {
      renderUsers()

      await screen.findByText('lee@example.com')
      expect(screen.getAllByLabelText(/requests a day$/)).toHaveLength(1)
    })
  })

  describe('what each row offers', () => {
    // What a row's menu holds, closed again after.
    const actionsOf = async (email: string) => {
      await userEvent.click(screen.getByRole('button', { name: menuOf(email) }))
      const actions = screen.getAllByRole('menuitem').map((item) => item.textContent)
      await userEvent.keyboard('{Escape}')
      return actions
    }

    it('lets a pending account be approved or removed', async () => {
      renderUsers()

      await screen.findByText('pat@example.com')
      const row = within(rowOf('pat@example.com'))
      expect(row.getByRole('button', { name: 'Approve pat@example.com' })).toBeEnabled()
      expect(await actionsOf('pat@example.com')).toEqual(['Send password reset', 'Remove access'])
    })

    it('lets an approved account be removed, and not approved again', async () => {
      renderUsers()

      await screen.findByText('lee@example.com')
      const row = within(rowOf('lee@example.com'))
      expect(row.queryByRole('button', { name: /^Approve/ })).toBeNull()
      expect(await actionsOf('lee@example.com')).toEqual(['Send password reset', 'Remove access'])
    })

    it('lets a removed account be approved again, with nothing else to do to it', async () => {
      renderUsers()

      await screen.findByText('kai@example.com')
      const row = within(rowOf('kai@example.com'))
      expect(row.getByText('Removed')).toBeVisible()
      expect(row.getByRole('button', { name: 'Approve kai@example.com' })).toBeEnabled()
      expect(row.queryByRole('button', { name: /^More/ })).toBeNull()
    })

    it('lets a suspended account have its access restored, or be removed', async () => {
      renderUsers()

      await screen.findByText('robin@example.com')
      const row = within(rowOf('robin@example.com'))
      expect(row.getByText('Suspended')).toBeVisible()
      expect(
        row.getByRole('button', { name: 'Restore access for robin@example.com' }),
      ).toBeEnabled()
      expect(row.queryByRole('button', { name: /^Approve/ })).toBeNull()
      expect(await actionsOf('robin@example.com')).toEqual(['Send password reset', 'Remove access'])
    })

    it('says when each account signed up, the owner too', async () => {
      server.members = EVERYONE.map((member) => ({
        ...member,
        signedUpAt: '2026-11-28T14:04:00+00:00',
      }))
      renderUsers()

      await screen.findByText('owner@example.com')
      const owner = within(rowOf('owner@example.com')).getByText(/^Signed up Nov 2[78], 2026, /)
      expect(owner).toHaveAttribute('datetime', '2026-11-28T14:04:00+00:00')
      expect(within(rowOf('lee@example.com')).getByText(/^Signed up /)).toBeVisible()
      expect(within(rowOf('kai@example.com')).getByText(/^Removed · Signed up /)).toBeVisible()
    })

    it('says nothing of a sign-up an older server does not send', async () => {
      renderUsers()

      await screen.findByText('pat@example.com')
      expect(within(rowOf('pat@example.com')).queryByText(/Signed up /)).toBeNull()
    })

    it("gives the owner's own row no buttons, and says whose it is", async () => {
      renderUsers()

      await screen.findByText('owner@example.com')
      const row = within(rowOf('owner@example.com'))
      expect(row.queryByRole('button')).toBeNull()
      expect(row.getByText('Owner')).toBeVisible()
    })
  })

  describe('Send password reset', () => {
    it('emails the account the reset link, says so, and changes no access', async () => {
      renderUsers()

      await reset('pat@example.com')

      expect(
        await screen.findByText(
          'A link to choose a new password is on its way to pat@example.com.',
        ),
      ).toBeVisible()
      expect(resetPasswordForEmail).toHaveBeenCalledWith('pat@example.com', {
        redirectTo: `${window.location.origin}/auth/confirm`,
      })
      expect(setMemberStatus).not.toHaveBeenCalled()
      expect(emailsIn(WAITING)).toEqual(['pat@example.com', 'sam@example.com'])
    })

    it('sends one at a time: every row waits while one is on its way', async () => {
      const sending = held<ResetResult>()
      resetPasswordForEmail.mockImplementation(() => sending.promise)
      renderUsers()

      await reset('pat@example.com')

      await userEvent.click(screen.getByRole('button', { name: menuOf('sam@example.com') }))
      expect(screen.getByRole('menuitem', { name: 'Send password reset' })).toBeDisabled()
      await act(async () => sending.answer({ data: {}, error: null }))
      // Not `toBeEnabled`: its message for the first, failing look prints the whole row, seconds of a slow runner's time.
      await waitFor(() =>
        expect(
          screen.getByRole('menuitem', { name: 'Send password reset' }).hasAttribute('disabled'),
        ).toBe(false),
      )
    })

    it('says when the account was sent an email a moment ago', async () => {
      resetPasswordForEmail.mockResolvedValue({
        data: null,
        error: new AuthApiError('Too many', 429, AUTH_ERRORS.overEmailSendRateLimit),
      })
      renderUsers()

      await reset('pat@example.com')

      expect(await screen.findByRole('alert')).toHaveTextContent(
        'pat@example.com was sent an email a moment ago. Wait a minute before sending another.',
      )
    })

    it('says when the email could not be sent, since the owner knows the account is there', async () => {
      resetPasswordForEmail.mockRejectedValue(new TypeError('Failed to fetch'))
      renderUsers()

      await reset('pat@example.com')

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

      await waitFor(() => expect(emailsIn(WAITING)).toEqual(['sam@example.com']))
      expect(setMemberStatus).toHaveBeenCalledWith({
        id: WAITING_PAT.id,
        change: { status: MEMBER_STATUSES.approved },
      })
      expect(listMembers).toHaveBeenCalledTimes(2)
      expect(emailsIn(APPROVED)).toContain('pat@example.com')
    })

    it('brings a removed account back without asking first', async () => {
      const user = userEvent.setup()
      renderUsers()

      await user.click(await screen.findByRole('button', { name: 'Approve kai@example.com' }))

      await waitFor(() => expect(emailsIn(NO_ACCESS)).toEqual(['robin@example.com']))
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

      await waitFor(() => expect(emailsIn(WAITING)).toEqual(['sam@example.com']))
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
      expect(emailsIn(WAITING)).toEqual(['pat@example.com', 'sam@example.com'])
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
    const askAboutSam = () => askToRemove('sam@example.com')

    it('asks first, in a dialog naming the account, and changes nothing until a choice is made', async () => {
      renderUsers()

      await askAboutSam()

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

    it('moves focus to Cancel, and puts it back on the menu when cancelled', async () => {
      const user = userEvent.setup()
      renderUsers()

      await askAboutSam()
      const cancel = screen.getByRole('button', { name: 'Cancel removing sam@example.com' })
      expect(cancel).toHaveFocus()
      await user.click(cancel)

      expect(setMemberStatus).not.toHaveBeenCalled()
      expect(screen.queryByRole('dialog')).toBeNull()
      expect(screen.getByRole('button', { name: menuOf('sam@example.com') })).toHaveFocus()
    })

    it('closes on Escape and changes nothing', async () => {
      const user = userEvent.setup()
      renderUsers()

      await askAboutSam()
      await user.keyboard('{Escape}')

      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
      expect(setMemberStatus).not.toHaveBeenCalled()
    })

    it('removes the account once confirmed, and moves it to No access', async () => {
      const user = userEvent.setup()
      renderUsers()

      await askAboutSam()
      await user.click(
        screen.getByRole('button', { name: 'Yes, remove access for sam@example.com' }),
      )

      await waitFor(() => expect(emailsIn(WAITING)).toEqual(['pat@example.com']))
      expect(screen.queryByRole('dialog')).toBeNull()
      expect(setMemberStatus).toHaveBeenCalledWith({
        id: WAITING_SAM.id,
        change: { status: MEMBER_STATUSES.revoked },
      })
      expect(emailsIn(NO_ACCESS)).toEqual([
        'sam@example.com',
        'kai@example.com',
        'robin@example.com',
      ])
    })

    it('suspends the account instead when asked, and moves it to No access', async () => {
      const user = userEvent.setup()
      renderUsers()

      await askToRemove('lee@example.com')
      await user.click(screen.getByRole('button', { name: 'Suspend lee@example.com' }))

      await waitFor(() => expect(emailsIn(APPROVED)).toEqual(['owner@example.com']))
      expect(setMemberStatus).toHaveBeenCalledWith({
        id: MEMBER_LEE.id,
        change: { status: MEMBER_STATUSES.suspended },
      })
      expect(within(rowOf('lee@example.com')).getByText('Suspended')).toBeVisible()
    })

    it('offers a suspended account only removal, and restores it without asking', async () => {
      const user = userEvent.setup()
      renderUsers()

      await askToRemove('robin@example.com')
      const dialog = within(screen.getByRole('dialog'))
      expect(dialog.queryByRole('button', { name: /^Suspend/ })).toBeNull()
      await user.click(dialog.getByRole('button', { name: 'Cancel removing robin@example.com' }))
      await user.click(screen.getByRole('button', { name: 'Restore access for robin@example.com' }))

      await waitFor(() => expect(emailsIn(NO_ACCESS)).toEqual(['kai@example.com']))
      expect(setMemberStatus).toHaveBeenCalledWith({
        id: HELD_ROBIN.id,
        change: { status: MEMBER_STATUSES.approved },
      })
    })

    it('says what went wrong when the removal fails, and asks no more', async () => {
      const user = userEvent.setup()
      setMemberStatus.mockRejectedValue(new Error('Supabase did not answer'))
      renderUsers()

      await askAboutSam()
      await user.click(
        screen.getByRole('button', { name: 'Yes, remove access for sam@example.com' }),
      )

      expect(await screen.findByRole('alert')).toHaveTextContent('Supabase did not answer')
      expect(emailsIn(WAITING)).toEqual(['pat@example.com', 'sam@example.com'])
      expect(screen.queryByRole('dialog')).toBeNull()
      expect(screen.getByRole('button', { name: menuOf('sam@example.com') })).toBeEnabled()
    })
  })
})
