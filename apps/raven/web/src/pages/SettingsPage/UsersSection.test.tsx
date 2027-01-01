import { afterEach, describe, expect, it, spyOn } from 'bun:test'
import { cleanup, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ADMIN_LOCK_STATES, ApiError } from '@raven/core'
import { api } from '@/lib/api'
import { UsersSection } from '@/pages/SettingsPage/UsersSection'
import { fakeAccount } from '@/test/authClient'
import { renderWithProviders } from '@/test/render'

describe('UsersSection with accounts off', () => {
  const spies = {
    get: spyOn(api, 'getAdminLock'),
    unlock: spyOn(api, 'unlockAdmin'),
    lock: spyOn(api, 'lockAdmin'),
    keep: spyOn(api, 'keepAdminUnlocked'),
  }

  afterEach(() => {
    cleanup()
    Object.values(spies).forEach((spy) => spy.mockReset())
  })

  const toggle = () => screen.getByRole('switch', { name: 'Admin lock' })

  it('turns off only with the password', async () => {
    const rightPassword = 'Soft-Wing-27'
    spies.unlock.mockImplementation(async (password) => {
      if (password !== rightPassword) {
        throw new ApiError({ status: 401, message: 'That password is not right.' })
      }
      return { state: ADMIN_LOCK_STATES.off }
    })
    renderWithProviders({
      ui: <UsersSection />,
      adminLock: { state: ADMIN_LOCK_STATES.on, available: true },
    })
    expect(screen.getAllByRole('region')).toHaveLength(1)
    expect(toggle()).toBeChecked()

    await userEvent.click(toggle())
    const password = screen.getByLabelText('Admin password')
    expect(password).toHaveFocus()
    await userEvent.type(password, 'soft-wing-27')
    await userEvent.click(screen.getByRole('button', { name: 'Turn off' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('That password is not right.')
    expect(toggle()).not.toBeChecked()

    await userEvent.type(screen.getByLabelText('Admin password'), rightPassword)
    await userEvent.click(screen.getByRole('button', { name: 'Turn off' }))
    await waitFor(() => expect(screen.queryByLabelText('Admin password')).toBeNull())
    expect(toggle()).not.toBeChecked()
    expect(spies.unlock.mock.calls).toEqual([['soft-wing-27'], [rightPassword]])
  })

  it('stays on when the password is not given after all', async () => {
    renderWithProviders({
      ui: <UsersSection />,
      adminLock: { state: ADMIN_LOCK_STATES.on, available: true },
    })
    await userEvent.click(toggle())
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByLabelText('Admin password')).toBeNull()
    expect(toggle()).toBeChecked()
    expect(spies.unlock).not.toHaveBeenCalled()
  })

  it('turns on after a wait, in which it goes off again with no password', async () => {
    spies.lock.mockImplementation(async () => ({
      state: ADMIN_LOCK_STATES.turningOn,
      remainingMs: 15_000,
    }))
    spies.keep.mockImplementation(async () => ({ state: ADMIN_LOCK_STATES.off }))
    renderWithProviders({ ui: <UsersSection />, adminLock: { state: ADMIN_LOCK_STATES.off } })
    expect(toggle()).not.toBeChecked()

    await userEvent.click(toggle())
    expect(await screen.findByText(/Turns on in 15 seconds/)).toBeInTheDocument()
    expect(toggle()).toBeChecked()

    await userEvent.click(toggle())
    await waitFor(() => expect(toggle()).not.toBeChecked())
    expect(spies.keep).toHaveBeenCalledTimes(1)
    expect(screen.queryByLabelText('Admin password')).toBeNull()
  })

  it('cannot be turned off until the server has a password', async () => {
    renderWithProviders({
      ui: <UsersSection />,
      adminLock: { state: ADMIN_LOCK_STATES.on, available: false },
    })
    expect(toggle()).toBeChecked()
    expect(toggle()).toBeDisabled()
    expect(screen.getByText(/to turn it off/)).toHaveTextContent(
      "Set ADMIN_PASSWORD in Raven's .env to turn it off.",
    )
  })
})

describe('UsersSection with accounts on', () => {
  const spies = { members: spyOn(api, 'listMembers'), lock: spyOn(api, 'getAdminLock') }

  afterEach(() => {
    cleanup()
    Object.values(spies).forEach((spy) => spy.mockReset())
  })

  it('lists the accounts to the owner, with no admin lock and no request for it', async () => {
    const owner = fakeAccount({ email: 'owner@example.com', isOwner: true })
    spies.members.mockResolvedValue([owner])
    renderWithProviders({ ui: <UsersSection />, account: owner })
    expect(await screen.findByText('owner@example.com')).toBeInTheDocument()
    expect(screen.queryByText(/admin lock/i)).toBeNull()
    expect(spies.lock).not.toHaveBeenCalled()
  })

  it('shows a member nothing, and asks for no one', () => {
    renderWithProviders({ ui: <UsersSection />, account: fakeAccount() })
    expect(screen.queryByRole('region')).toBeNull()
    expect(spies.members).not.toHaveBeenCalled()
  })
})
