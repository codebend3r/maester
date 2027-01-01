import { afterAll, afterEach, beforeEach, describe, expect, it, spyOn } from 'bun:test'
import { type AccountPreferences, DATE_FORMATS, THEMES, THEME_MODES } from '@raven/core'
import { cleanup, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { accountDataFor } from '@/lib/accountData'
import { AppearanceSection } from '@/pages/SettingsPage/AppearanceSection'
import { fakeAccount, readyConfig } from '@/test/authClient'
import { useCardSize } from '@/stores/cardSize'
import { useTheme } from '@/stores/theme'
import { renderWithProviders } from '@/test/render'

const monthFirst = () => screen.findByRole('radio', { name: /Oct 29, 1982/ })
const dayFirst = () => screen.findByRole('radio', { name: /29 Oct 1982/ })

describe('the Dates group', () => {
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
    renderWithProviders({ ui: <AppearanceSection /> })
    expect(screen.queryByRole('region', { name: 'Dates' })).toBeNull()
    expect(screen.queryByRole('radio', { name: /1982/ })).toBeNull()
  })

  it("offers both formats by their own examples, the account's chosen", async () => {
    spies.read.mockImplementation(async () => ({
      showPinServers: true,
      dateFormat: DATE_FORMATS.dayFirst,
    }))
    renderWithProviders({ ui: <AppearanceSection />, account: fakeAccount() })
    expect(await screen.findByRole('region', { name: 'Dates' })).toBeInTheDocument()
    await waitFor(async () => expect(await dayFirst()).toBeChecked())
    expect(await monthFirst()).not.toBeChecked()
    expect(screen.getAllByRole('radio', { name: /1982/ })).toHaveLength(2)
  })

  it('holds still until what the account keeps is read', async () => {
    const kept = Promise.withResolvers<AccountPreferences>()
    spies.read.mockImplementation(() => kept.promise)
    renderWithProviders({ ui: <AppearanceSection />, account: fakeAccount() })
    expect(await dayFirst()).toBeDisabled()
    kept.resolve({ showPinServers: false, dateFormat: DATE_FORMATS.monthFirst })
    await waitFor(async () => expect(await dayFirst()).toBeEnabled())
  })

  it('writes the chosen format with the other preference as the account keeps it', async () => {
    renderWithProviders({ ui: <AppearanceSection />, account: fakeAccount() })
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
    renderWithProviders({ ui: <AppearanceSection />, account: fakeAccount() })
    const choice = await dayFirst()
    await waitFor(() => expect(choice).toBeEnabled())
    await userEvent.click(choice)
    await waitFor(() => expect(choice).toBeChecked())
    answer.reject(new Error('The database is away.'))
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Could not save: The database is away.',
    )
    expect(choice).not.toBeChecked()
    expect(await monthFirst()).toBeChecked()
  })
})

describe('the Theme and Cards groups', () => {
  afterEach(() => {
    cleanup()
    useTheme.getState().setMode(THEME_MODES.system)
  })

  it('wears one theme, every theme offered by its name', async () => {
    renderWithProviders({ ui: <AppearanceSection /> })
    await userEvent.click(screen.getByRole('radio', { name: 'One theme' }))
    expect(useTheme.getState().choice.themeMode).toBe(THEME_MODES.single)
    expect(screen.queryByRole('radio', { name: 'When dark' })).toBeNull()
    const last = THEMES.at(-1)!
    await userEvent.click(screen.getByRole('radio', { name: last.name }))
    expect(useTheme.getState().theme).toBe(last.id)
    expect(THEMES.map(({ name }) => screen.getByRole('radio', { name }))).toHaveLength(
      THEMES.length,
    )
  })

  it('matches the device with a theme for each, and says which is used when', async () => {
    useTheme.getState().setMode(THEME_MODES.system)
    renderWithProviders({ ui: <AppearanceSection /> })
    await userEvent.click(screen.getByRole('radio', { name: 'When light' }))
    const first = THEMES[0]
    await userEvent.click(screen.getByRole('radio', { name: first.name }))
    await userEvent.click(screen.getByRole('radio', { name: 'When dark' }))
    const last = THEMES.at(-1)!
    await userEvent.click(screen.getByRole('radio', { name: last.name }))
    expect(useTheme.getState().choice).toMatchObject({
      lightTheme: first.id,
      darkTheme: last.id,
    })
    expect(screen.getByText('Used when light')).toBeInTheDocument()
    expect(screen.getByText('Used when dark')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('radio', { name: first.name }))
    expect(screen.getByText('Used when light or dark')).toBeInTheDocument()
  })

  it('shares one card size, or keeps one for each library', async () => {
    const wasShared = useCardSize.getState().isShared
    renderWithProviders({ ui: <AppearanceSection /> })
    const shared = screen.getByRole('switch', { name: 'One card size everywhere' })
    await userEvent.click(shared)
    expect(useCardSize.getState().isShared).toBe(!wasShared)
    await userEvent.click(shared)
    expect(useCardSize.getState().isShared).toBe(wasShared)
  })
})
