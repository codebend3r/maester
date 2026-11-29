import { afterAll, afterEach, beforeEach, describe, expect, it, spyOn } from 'bun:test'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { api } from '@/lib/api'
import { accountDataFor } from '@/lib/accountData'
import { PinsSection } from '@/pages/SettingsPage/PinsSection'
import { PINS_COPY } from '@/pages/SettingsPage/pinsCopy'
import { fakeAccount, readyConfig } from '@/test/authClient'
import { library } from '@/test/fixtures'
import { renderWithProviders } from '@/test/render'
import { pin } from '@/test/servers'

describe('the Pinned libraries section', () => {
  const accountData = accountDataFor(readyConfig)
  const spies = {
    list: spyOn(api, 'listLibraries'),
    pins: spyOn(accountData, 'listPins'),
    custom: spyOn(accountData, 'pinsAreCustom'),
    setPins: spyOn(accountData, 'setPins'),
    reset: spyOn(accountData, 'resetPins'),
    servers: spyOn(accountData, 'listServers'),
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
  })

  afterEach(() => Object.values(spies).forEach((spy) => spy.mockReset()))

  afterAll(() => Object.values(spies).forEach((spy) => spy.mockRestore()))

  /** The pins the last write sent, by their library. */
  const written = () =>
    (spies.setPins.mock.calls.at(-1)?.[0].pins ?? []).map((sent) => sent.libraryId)

  it('lists the pins in their order and moves one down past the next', async () => {
    renderWithProviders({ ui: <PinsSection />, account: fakeAccount({ isOwner: true }) })
    await userEvent.click(await screen.findByRole('button', { name: PINS_COPY.moveDown('Films') }))
    await waitFor(() => expect(written()).toEqual([2, 1]))
    expect(screen.getByText(PINS_COPY.ownerDefault)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: PINS_COPY.reset })).toBeNull()
  })

  it('unpins one, keeping the rest', async () => {
    renderWithProviders({ ui: <PinsSection />, account: fakeAccount() })
    await userEvent.click(await screen.findByRole('button', { name: PINS_COPY.unpinName('Films') }))
    await waitFor(() => expect(written()).toEqual([2]))
  })

  it('tells a member who follows the default pins so, with no way back to offer', async () => {
    renderWithProviders({ ui: <PinsSection />, account: fakeAccount() })
    expect(await screen.findByText(PINS_COPY.following)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: PINS_COPY.reset })).toBeNull()
  })

  it('offers a member with their own list the way back to the default', async () => {
    spies.custom.mockImplementation(async () => true)
    renderWithProviders({ ui: <PinsSection />, account: fakeAccount() })
    await userEvent.click(await screen.findByRole('button', { name: PINS_COPY.reset }))
    await waitFor(() => expect(spies.reset).toHaveBeenCalled())
  })
})
