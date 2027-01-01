import { afterAll, afterEach, beforeEach, describe, expect, it, spyOn } from 'bun:test'
import { ApiError } from '@raven/core'
import { HTTP_STATUSES } from '@shared/http'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { accountDataFor } from '@/lib/accountData'
import { ProfileGroup } from '@/pages/SettingsPage/ProfileGroup'
import { fakeAccount, readyConfig } from '@/test/authClient'
import { renderWithProviders } from '@/test/render'

const AVATAR = 'data:image/webp;base64,UklGRg=='

describe('ProfileGroup', () => {
  const accountData = accountDataFor(readyConfig)
  const spies = {
    read: spyOn(accountData, 'readProfile'),
    write: spyOn(accountData, 'setProfile'),
  }

  beforeEach(() => {
    spies.read.mockImplementation(async () => ({ username: null, avatar: null }))
    spies.write.mockImplementation(async (changes) => ({
      username: null,
      avatar: null,
      ...changes,
    }))
  })

  afterEach(() => {
    cleanup()
    Object.values(spies).forEach((spy) => spy.mockReset())
  })

  afterAll(() => Object.values(spies).forEach((spy) => spy.mockRestore()))

  const account = fakeAccount({ email: 'jordan@example.com' })

  const renderProfile = () =>
    renderWithProviders({ ui: <ProfileGroup account={account} />, account })

  const region = () => screen.getByRole('region', { name: 'Profile' })
  const usernameField = () => within(region()).getByRole('textbox', { name: 'Username' })
  const save = () => within(region()).getByRole('button', { name: 'Save' })

  it('offers a picture and a username to an account that has neither', async () => {
    renderProfile()
    expect(await screen.findByRole('textbox', { name: 'Username' })).toHaveValue('')
    expect(within(region()).getByText('J')).toBeInTheDocument()
    expect(within(region()).getByRole('button', { name: 'Change picture' })).toBeEnabled()
    expect(within(region()).queryByRole('button', { name: 'Remove picture' })).toBeNull()
    expect(save()).toBeDisabled()
  })

  it('checks the username as it is typed and saves it trimmed', async () => {
    const user = userEvent.setup()
    renderProfile()
    await user.type(await screen.findByRole('textbox', { name: 'Username' }), 'ab')
    expect(within(region()).getByText('A username needs at least 3 characters.')).toBeVisible()
    expect(usernameField()).toHaveAttribute('aria-invalid', 'true')
    expect(save()).toBeDisabled()

    await user.type(usernameField(), ' c!')
    expect(
      within(region()).getByText('Use only letters, digits, dots, dashes and underscores.'),
    ).toBeVisible()

    await user.clear(usernameField())
    await user.type(usernameField(), ' ada_99 ')
    await user.click(save())
    await waitFor(() => expect(spies.write).toHaveBeenCalledWith({ username: 'ada_99' }))
    expect(await within(region()).findByRole('status')).toHaveTextContent('Saved.')
  })

  it('says a username is taken in its own words', async () => {
    spies.write.mockImplementation(async () => {
      throw new ApiError({ status: HTTP_STATUSES.conflict, message: 'duplicate key' })
    })
    const user = userEvent.setup()
    renderProfile()
    await user.type(await screen.findByRole('textbox', { name: 'Username' }), 'lovelace')
    await user.click(save())
    expect(await within(region()).findByRole('alert')).toHaveTextContent(
      'That username is taken. Try another.',
    )
  })

  it('clears a username saved empty', async () => {
    spies.read.mockImplementation(async () => ({ username: 'lovelace', avatar: null }))
    const user = userEvent.setup()
    renderProfile()
    await waitFor(() => expect(usernameField()).toHaveValue('lovelace'))
    await user.clear(usernameField())
    await user.click(save())
    await waitFor(() => expect(spies.write).toHaveBeenCalledWith({ username: null }))
  })

  it('shows the kept picture, and takes it away', async () => {
    spies.read.mockImplementation(async () => ({ username: null, avatar: AVATAR }))
    const user = userEvent.setup()
    renderProfile()
    const remove = await screen.findByRole('button', { name: 'Remove picture' })
    expect(region().querySelector('img')).toHaveAttribute('src', AVATAR)
    expect(within(region()).getByRole('button', { name: 'Change picture' })).toBeEnabled()
    await user.click(remove)
    await waitFor(() => expect(spies.write).toHaveBeenCalledWith({ avatar: null }))
    expect(await within(region()).findByRole('button', { name: 'Change picture' })).toBeEnabled()
  })

  it('says a chosen file is no picture it can keep, and sends nothing', async () => {
    const user = userEvent.setup()
    renderProfile()
    await screen.findByRole('button', { name: 'Change picture' })
    const input = within(region()).getByLabelText('Picture')
    await user.upload(input, new File(['not a picture'], 'notes.png', { type: 'image/png' }))
    expect(await within(region()).findByRole('alert')).toHaveTextContent(
      'That file could not be read as a picture, or it came out too large to keep.',
    )
    expect(spies.write).not.toHaveBeenCalled()
  })

  it("says whose account it is, and the owner's", async () => {
    const owner = fakeAccount({ email: 'jordan@example.com', isOwner: true })
    spies.read.mockImplementation(async () => ({ username: 'lovelace', avatar: null }))
    renderWithProviders({ ui: <ProfileGroup account={owner} />, account: owner })
    expect(await within(region()).findByText('lovelace')).toBeInTheDocument()
    expect(within(region()).getByText('jordan@example.com · Owner')).toBeInTheDocument()
    cleanup()
    // With no username the address is the name already, so it is not said twice.
    spies.read.mockImplementation(async () => ({ username: null, avatar: null }))
    renderWithProviders({ ui: <ProfileGroup account={owner} />, account: owner })
    expect(await within(region()).findByRole('textbox', { name: 'Username' })).toBeInTheDocument()
    expect(within(region()).getAllByText(/jordan@example\.com/)).toHaveLength(1)
    expect(within(region()).getByText('Owner')).toBeInTheDocument()
  })

  it('offers nothing to change where no database keeps a profile', () => {
    renderWithProviders({ ui: <ProfileGroup account={account} /> })
    expect(within(region()).queryByRole('textbox')).toBeNull()
    expect(within(region()).queryByRole('button')).toBeNull()
  })
})
