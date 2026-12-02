import { afterAll, afterEach, beforeEach, describe, expect, it, spyOn } from 'bun:test'
import { type AccountPreferences, DATE_FORMATS } from '@raven/core'
import { cleanup, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { accountDataFor } from '@/lib/accountData'
import { DateFormatSection } from '@/pages/SettingsPage/DateFormatSection'
import { fakeAccount, readyConfig } from '@/test/authClient'
import { renderWithProviders } from '@/test/render'

const monthFirst = () => screen.findByRole('radio', { name: /Oct 29, 1982/ })
const dayFirst = () => screen.findByRole('radio', { name: /29 Oct 1982/ })

describe('DateFormatSection', () => {
  const accountData = accountDataFor(readyConfig)
  const spies = {
    read: spyOn(accountData, 'readPreferences'),
    write: spyOn(accountData, 'setPreferences'),
  }

  beforeEach(() => {
    spies.read.mockImplementation(async () => ({
      showPinServers: false,
      dateFormat: DATE_FORMATS.monthFirst,
    }))
    spies.write.mockImplementation(async (written) => written)
  })

  afterEach(() => {
    cleanup()
    Object.values(spies).forEach((spy) => spy.mockReset())
  })

  afterAll(() => Object.values(spies).forEach((spy) => spy.mockRestore()))

  it('shows nothing with accounts off, where nothing can keep the choice', () => {
    renderWithProviders({ ui: <DateFormatSection /> })
    expect(screen.queryByRole('region', { name: 'Dates' })).toBeNull()
    expect(screen.queryByRole('radio')).toBeNull()
  })

  it("offers both formats by their own examples, the account's chosen", async () => {
    spies.read.mockImplementation(async () => ({
      showPinServers: true,
      dateFormat: DATE_FORMATS.dayFirst,
    }))
    renderWithProviders({ ui: <DateFormatSection />, account: fakeAccount() })
    expect(await screen.findByRole('region', { name: 'Dates' })).toBeInTheDocument()
    await waitFor(async () => expect(await dayFirst()).toBeChecked())
    expect(await monthFirst()).not.toBeChecked()
    expect(screen.getAllByRole('radio')).toHaveLength(2)
  })

  it('holds still until what the account keeps is read', async () => {
    const kept = Promise.withResolvers<AccountPreferences>()
    spies.read.mockImplementation(() => kept.promise)
    renderWithProviders({ ui: <DateFormatSection />, account: fakeAccount() })
    expect(await dayFirst()).toBeDisabled()
    kept.resolve({ showPinServers: false, dateFormat: DATE_FORMATS.monthFirst })
    await waitFor(async () => expect(await dayFirst()).toBeEnabled())
  })

  it('writes the chosen format with the other preference as the account keeps it', async () => {
    renderWithProviders({ ui: <DateFormatSection />, account: fakeAccount() })
    const choice = await dayFirst()
    await waitFor(() => expect(choice).toBeEnabled())
    expect(await monthFirst()).toBeChecked()
    await userEvent.click(choice)
    await waitFor(() =>
      expect(spies.write).toHaveBeenCalledWith({
        showPinServers: false,
        dateFormat: DATE_FORMATS.dayFirst,
      }),
    )
    await waitFor(() => expect(choice).toBeChecked())
    expect(choice).toBeEnabled()
  })

  it('shows the choice at once, then goes back and says why when it is refused', async () => {
    const answer = Promise.withResolvers<AccountPreferences>()
    spies.write.mockImplementation(() => answer.promise)
    renderWithProviders({ ui: <DateFormatSection />, account: fakeAccount() })
    const choice = await dayFirst()
    await waitFor(() => expect(choice).toBeEnabled())
    await userEvent.click(choice)
    await waitFor(() => expect(choice).toBeChecked())
    answer.reject(new Error('The database is away.'))
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Could not save your date format: The database is away.',
    )
    expect(choice).not.toBeChecked()
    expect(await monthFirst()).toBeChecked()
  })
})
