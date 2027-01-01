import { afterEach, beforeEach, describe, expect, it, spyOn } from 'bun:test'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ADMIN_LOCK_STATES, type Account, AUTH_CONFIG_STATES, MEMBER_STATUSES } from '@raven/core'
import { SETTINGS_SECTIONS } from '@raven/ui/headless'
import { Route, Routes, useLocation } from 'react-router-dom'
import { api } from '@/lib/api'
import { APP_PATHS } from '@/lib/appPaths'
import { AdminRedirect } from '@/pages/SettingsPage/AdminRedirect'
import { SettingsPage } from '@/pages/SettingsPage/SettingsPage'
import { useAuthSession } from '@/stores/authSession'
import { useServerReach } from '@/stores/serverReach'
import { fakeAccount } from '@/test/authClient'
import { asDesktop, downloadsMain } from '@/test/desktop'
import { renderWithProviders } from '@/test/render'

const YOURS = ['Appearance', 'Playback', 'Subtitles', 'Audio', 'Servers and libraries']

const SERVERS_OWN = ['Streaming', 'Library', 'Remote access', 'Users']

const spies = {
  members: spyOn(api, 'listMembers'),
  lock: spyOn(api, 'getAdminLock'),
  playback: spyOn(api, 'getPlaybackSettings'),
}

beforeEach(() => spies.members.mockResolvedValue([]))

afterEach(() => {
  cleanup()
  Object.values(spies).forEach((spy) => spy.mockReset())
  useAuthSession.setState({ client: null, session: null })
})

const nav = () => screen.getByRole('navigation', { name: 'Settings' })

const sections = () =>
  within(nav())
    .getAllByRole('link')
    .map((link) => link.textContent)

const openSection = () => screen.getByRole('heading', { level: 2 })

const sectionLink = (name: string) => within(nav()).getByRole('link', { name })

describe('the sections of SettingsPage', () => {
  it('lists what a server without accounts has, its own sections under This server', () => {
    renderWithProviders({ ui: <SettingsPage /> })
    expect(sections()).toEqual(['Account', ...YOURS, 'Requests', 'About', ...SERVERS_OWN])
    expect(
      within(within(nav()).getByRole('list', { name: 'This server' }))
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual(SERVERS_OWN)
    expect(spies.members).not.toHaveBeenCalled()
  })

  it('keeps only Users of the server while the admin lock is on, which holds the lock', async () => {
    renderWithProviders({
      ui: <SettingsPage />,
      adminLock: { state: ADMIN_LOCK_STATES.on, available: true },
    })
    expect(sections()).toEqual(['Account', ...YOURS, 'Requests', 'About', 'Users'])
    await userEvent.click(sectionLink('Users'))
    expect(screen.getByRole('switch', { name: 'Admin lock' })).toBeChecked()
  })

  it('leaves out Account and the server while accounts cannot be reached', () => {
    renderWithProviders({
      ui: <SettingsPage />,
      authConfig: { state: AUTH_CONFIG_STATES.unavailable },
    })
    expect(sections()).toEqual([...YOURS, 'Requests', 'About'])
  })

  const renderAs = (account: Account) => renderWithProviders({ ui: <SettingsPage />, account })

  it('leaves them out for an account that is not approved, owner or not', () => {
    renderAs(fakeAccount({ status: MEMBER_STATUSES.pending, isOwner: true }))
    expect(sections()).toEqual([...YOURS, 'Requests', 'About'])
    expect(spies.members).not.toHaveBeenCalled()
  })

  it('shows a member their account and nothing of the server', () => {
    renderAs(fakeAccount())
    expect(sections()).toEqual(['Account', ...YOURS, 'Requests', 'About'])
    expect(spies.members).not.toHaveBeenCalled()
    expect(spies.lock).not.toHaveBeenCalled()
  })

  it('shows the owner the server too', () => {
    renderAs(fakeAccount({ isOwner: true }))
    expect(sections()).toEqual(['Account', ...YOURS, 'Requests', 'About', ...SERVERS_OWN])
    expect(spies.lock).not.toHaveBeenCalled()
  })

  it('adds Downloads inside Raven', () => {
    asDesktop(downloadsMain())
    renderWithProviders({ ui: <SettingsPage /> })
    expect(sections()).toContain('Downloads')
  })

  it('keeps what needs no server while it is out of reach', () => {
    asDesktop(downloadsMain())
    useServerReach.setState({ isOffline: true })
    renderWithProviders({ ui: <SettingsPage />, playback: null, display: null, authConfig: null })
    expect(sections()).toEqual([
      'Appearance',
      'Playback',
      'Subtitles',
      'Audio',
      'Downloads',
      'Servers and libraries',
      'About',
    ])
    expect(spies.playback).not.toHaveBeenCalled()
  })
})

describe('the section open', () => {
  it('is the first until the address names one, and marked in the list', async () => {
    renderWithProviders({ ui: <SettingsPage /> })
    expect(openSection()).toHaveTextContent('Account')
    expect(sectionLink('Account')).toHaveAttribute('aria-current', 'page')
    await userEvent.click(sectionLink('Subtitles'))
    expect(openSection()).toHaveTextContent('Subtitles')
    expect(sectionLink('Subtitles')).toHaveAttribute('aria-current', 'page')
    expect(sectionLink('Account')).not.toHaveAttribute('aria-current')
    expect(screen.getByRole('region', { name: 'Subtitle style' })).toBeInTheDocument()
  })

  it.each([
    ['playback', 'Playback'],
    ['remote-access', 'Remote access'],
    // The tabs Settings had before.
    ['advanced', 'Playback'],
    ['audio', 'Audio'],
    ['nowhere', 'Account'],
    // A word every object has, which names no section.
    ['constructor', 'Account'],
  ])('opens from an address that says %s', (tab, name) => {
    renderWithProviders({ ui: <SettingsPage />, route: `${APP_PATHS.settings}?tab=${tab}` })
    expect(openSection()).toHaveTextContent(name)
  })

  it("opens Downloads from the old This app tab's address", () => {
    asDesktop(downloadsMain())
    renderWithProviders({ ui: <SettingsPage />, route: `${APP_PATHS.settings}?tab=host` })
    expect(openSection()).toHaveTextContent('Downloads')
  })

  it("opens Account as Last.fm's sign-in comes back", async () => {
    renderWithProviders({ ui: <SettingsPage />, route: `${APP_PATHS.settings}?scrobbling=linked` })
    expect(openSection()).toHaveTextContent('Account')
    expect(await screen.findByText('Last.fm is linked.')).toBeInTheDocument()
  })
})

describe('AdminRedirect', () => {
  const Address = () => {
    const { pathname, search } = useLocation()
    return <p data-testid="address">{`${pathname}${search}`}</p>
  }

  type RenderAdminProps = Partial<Omit<Parameters<typeof renderWithProviders>[0], 'ui'>>

  const renderAdmin = (props: RenderAdminProps) =>
    renderWithProviders({
      ui: (
        <Routes>
          <Route path={APP_PATHS.admin} element={<AdminRedirect />} />
          <Route path="*" element={<Address />} />
        </Routes>
      ),
      ...props,
    })

  it.each([
    [APP_PATHS.admin, SETTINGS_SECTIONS.streaming],
    [`${APP_PATHS.admin}?tab=playback`, SETTINGS_SECTIONS.streaming],
    [`${APP_PATHS.admin}?tab=server`, SETTINGS_SECTIONS.library],
    [`${APP_PATHS.admin}?tab=access`, SETTINGS_SECTIONS.remoteAccess],
    [`${APP_PATHS.admin}?tab=users`, SETTINGS_SECTIONS.users],
    [`${APP_PATHS.admin}?tab=constructor`, SETTINGS_SECTIONS.streaming],
  ])('opens %s in Settings', (route, section) => {
    renderAdmin({ route, account: fakeAccount({ isOwner: true }) })
    expect(screen.getByTestId('address')).toHaveTextContent(`${APP_PATHS.settings}?tab=${section}`)
  })

  it('opens the admin lock while it is on, once it is read', async () => {
    spies.lock.mockResolvedValue({ state: ADMIN_LOCK_STATES.on, available: true })
    renderAdmin({ route: `${APP_PATHS.admin}?tab=server`, adminLock: null })
    expect(screen.queryByTestId('address')).toBeNull()
    await waitFor(() =>
      expect(screen.getByTestId('address')).toHaveTextContent(
        `${APP_PATHS.settings}?tab=${SETTINGS_SECTIONS.users}`,
      ),
    )
  })
})
