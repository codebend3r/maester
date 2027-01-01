import { afterAll, afterEach, beforeEach, describe, expect, it, spyOn } from 'bun:test'
import { DATE_FORMATS } from '@raven/core'
import { PIN_LIST_COPY } from '@raven/ui/headless'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { api } from '@/lib/api'
import { accountDataFor } from '@/lib/accountData'
import { ServersSection } from '@/pages/SettingsPage/ServersSection'
import { fakeAccount, readyConfig } from '@/test/authClient'
import { library } from '@/test/fixtures'
import { renderWithProviders } from '@/test/render'
import { pin } from '@/test/servers'

describe('the Pinned libraries group', () => {
  const accountData = accountDataFor(readyConfig)
  const spies = {
    list: spyOn(api, 'listLibraries'),
    pins: spyOn(accountData, 'listPins'),
    custom: spyOn(accountData, 'pinsAreCustom'),
    setPins: spyOn(accountData, 'setPins'),
    reset: spyOn(accountData, 'resetPins'),
    servers: spyOn(accountData, 'listServers'),
    preferences: spyOn(accountData, 'readPreferences'),
    setPreferences: spyOn(accountData, 'setPreferences'),
  }

  beforeEach(() => {
    spies.list.mockImplementation(async () => [
      library({ id: 1, name: 'Films' }),
      library({ id: 2, name: 'Clips' }),
    ])
    spies.pins.mockImplementation(async () => [pin({ libraryId: 1 }), pin({ libraryId: 2 })])
    spies.custom.mockImplementation(async () => false)
    spies.setPins.mockImplementation(async () => undefined)
    spies.reset.mockImplementation(async () => undefined)
    spies.servers.mockImplementation(async () => [])
    spies.preferences.mockImplementation(async () => ({
      showPinServers: true,
      dateFormat: DATE_FORMATS.dayFirst,
    }))
    spies.setPreferences.mockImplementation(async (written) => written)
  })

  afterEach(() => Object.values(spies).forEach((spy) => spy.mockReset()))

  afterAll(() => Object.values(spies).forEach((spy) => spy.mockRestore()))

  // The pins the last write sent, by their library.
  const written = () =>
    (spies.setPins.mock.calls.at(-1)?.[0].pins ?? []).map((sent) => sent.libraryId)

  it('lists the pins in their order and moves one down past the next', async () => {
    renderWithProviders({ ui: <ServersSection />, account: fakeAccount({ isOwner: true }) })
    await userEvent.click(
      await screen.findByRole('button', { name: PIN_LIST_COPY.moveDown('Films') }),
    )
    await waitFor(() => expect(written()).toEqual([2, 1]))
    expect(screen.getByText(PIN_LIST_COPY.ownerDefault)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: PIN_LIST_COPY.reset })).toBeNull()
  })

  it('unpins one, keeping the rest', async () => {
    renderWithProviders({ ui: <ServersSection />, account: fakeAccount() })
    await userEvent.click(
      await screen.findByRole('button', { name: PIN_LIST_COPY.unpinName('Films') }),
    )
    await waitFor(() => expect(written()).toEqual([2]))
  })

  it('tells a member who follows the default pins so, with no way back to offer', async () => {
    renderWithProviders({ ui: <ServersSection />, account: fakeAccount() })
    expect(await screen.findByText(PIN_LIST_COPY.following)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: PIN_LIST_COPY.reset })).toBeNull()
  })

  it('offers a member with their own list the way back to the default', async () => {
    spies.custom.mockImplementation(async () => true)
    renderWithProviders({ ui: <ServersSection />, account: fakeAccount() })
    await userEvent.click(await screen.findByRole('button', { name: PIN_LIST_COPY.reset }))
    await waitFor(() => expect(spies.reset).toHaveBeenCalled())
  })

  it("turns the pins' server names off for the account, its date format kept as it is", async () => {
    renderWithProviders({ ui: <ServersSection />, account: fakeAccount() })
    const toggle = await screen.findByRole('switch', { name: 'Show server names' })
    await waitFor(() => expect(toggle).toBeEnabled())
    expect(toggle).toBeChecked()
    await userEvent.click(toggle)
    await waitFor(() =>
      expect(spies.setPreferences).toHaveBeenCalledWith({
        showPinServers: false,
        dateFormat: DATE_FORMATS.dayFirst,
      }),
    )
    await waitFor(() => expect(toggle).not.toBeChecked())
  })

  it('is not there with accounts off, where nothing can keep the pins', () => {
    renderWithProviders({ ui: <ServersSection /> })
    expect(screen.getByRole('region', { name: 'Your servers' })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Pinned libraries' })).toBeNull()
  })
})
