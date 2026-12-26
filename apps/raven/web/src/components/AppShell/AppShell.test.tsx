import { afterAll, afterEach, beforeEach, describe, expect, it, spyOn } from 'bun:test'
import {
  type Account,
  ADMIN_LOCK_STATES,
  type AdminLock,
  DESKTOP_PATHS,
  DESKTOP_REPLIES,
  DESKTOP_REQUESTS,
  DOWNLOAD_STATUS_KINDS,
  isLibraryKind,
  KINDS,
  type LibraryPin,
  PAGE_PATHS,
} from '@raven/core'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router-dom'
import { AppShell } from '@/components/AppShell/AppShell'
import { api, apiAt } from '@/lib/api'
import { ravenVersion } from '@/lib/version'
import { useAuthSession } from '@/stores/authSession'
import { useDesktopBridge } from '@/stores/desktop'
import { APP_HOST_OF, APP_HOSTS, useAppHostStore } from '@/stores/appHost'
import { useDownloadsHostStore } from '@/stores/downloadsHost'
import { useServerReach } from '@/stores/serverReach'
import { useSideMenu } from '@/stores/sideMenu'
import { fakeAccount, readyConfig } from '@/test/authClient'
import { accountDataFor } from '@/lib/accountData'
import { MELEYS_ID, MELEYS_ORIGIN, meleysRow, pin } from '@/test/servers'
import { useActiveServer } from '@raven/ui/headless'
import { asBrowserDownloads, fakeEngine } from '@/test/browserDownloads'
import { FakeEventSource } from '@/test/eventSource'
import { asDesktop, DL_2, downloadsMain, fakeClient, viewOf } from '@/test/desktop'
import { library, liveDownload, liveStream } from '@/test/fixtures'
import { musicLibrary } from '@/test/music'
import { renderWithProviders } from '@/test/render'
import { MEDIUM_SCREEN } from '@/components/AppShell/useIsMediumScreen'
import { APP_PATHS } from '@/lib/appPaths'

type RenderShellProps = {
  route: string
  adminLock?: AdminLock
  // Who is signed in: the owner unless named, and no one, with accounts off, for null.
  account?: Account | null
}

const OWNER = fakeAccount({ isOwner: true })

const renderShell = ({ route, adminLock, account = OWNER }: RenderShellProps) =>
  renderWithProviders({
    ui: (
      <Routes>
        <Route element={<AppShell />}>
          <Route index element={<p>home</p>} />
          <Route path="libraries" element={<p>libraries</p>} />
          <Route path="favourites" element={<p>favourites</p>} />
          <Route path="libraries/:id" element={<p>library</p>} />
          <Route
            path="search"
            element={
              <label>
                Search <input />
              </label>
            }
          />
        </Route>
      </Routes>
    ),
    route,
    adminLock,
    account,
  })

const nav = () => screen.getByRole('navigation', { name: 'Main' })
const tabs = () => screen.getByRole('navigation', { name: 'Tabs' })
const logo = () => screen.getByRole('link', { name: 'Raven' })
const toggle = () => screen.getByRole('button', { name: 'Side menu' })
const iconOf = (element: HTMLElement) => element.querySelector('svg')?.dataset.icon
const iconsOf = (element: HTMLElement) =>
  [...element.querySelectorAll('svg')].map((svg) => svg.dataset.icon)

const SCREEN_SIZES = { wide: 'wide', medium: 'medium' } as const

/**
 * `all` matches any screen and `not all` none, so only a medium screen
 * matches the side menu's query for one.
 */
const real = window.matchMedia.bind(window)
const screenOf =
  (size: (typeof SCREEN_SIZES)[keyof typeof SCREEN_SIZES]) =>
  (query: string): MediaQueryList =>
    real(size === SCREEN_SIZES.medium && query === MEDIUM_SCREEN ? 'all' : 'not all')

// The row of browsing places along the top of the page.
const browse = () => screen.findByRole('navigation', { name: 'Browse' })

describe('AppShell', () => {
  const list = spyOn(api, 'listLibraries')
  // The account pinned every library its home server lists, as each test's list says.
  const pinEveryListed = async (): Promise<LibraryPin[]> =>
    ((await list.getMockImplementation()?.()) ?? []).map((listed) => pin({ libraryId: listed.id }))
  const spies = {
    list,
    media: spyOn(window, 'matchMedia'),
    pins: spyOn(accountDataFor(readyConfig), 'listPins').mockImplementation(pinEveryListed),
    servers: spyOn(accountDataFor(readyConfig), 'listServers').mockImplementation(async () => []),
    meleys: spyOn(apiAt(MELEYS_ORIGIN), 'listLibraries'),
    streams: spyOn(api, 'listLiveStreams'),
  }

  // Manage opens folded; the tests that read its links start with it open.
  beforeEach(() => {
    spies.media.mockImplementation(screenOf(SCREEN_SIZES.wide))
    spies.streams.mockImplementation(async () => [])
    useSideMenu.setState({ isManageOpen: true })
  })

  afterEach(() => {
    cleanup()
    spies.list.mockReset()
    spies.streams.mockClear()
    spies.streams.mockImplementation(async () => [])
    useAuthSession.setState({ session: null })
  })

  afterAll(() => {
    spies.media.mockRestore()
    spies.pins.mockRestore()
    spies.servers.mockRestore()
    spies.meleys.mockRestore()
    spies.streams.mockRestore()
  })

  it('offers the music mode in the menu, and leaves the tabs their pages, once a music library exists', async () => {
    spies.list.mockImplementation(async () => [musicLibrary()])
    renderShell({ route: '/' })
    const music = await within(await browse()).findByRole('link', { name: 'Music' })
    expect(music).toHaveAttribute('href', '/music')
    expect(iconOf(music)).toBe('music')
    expect(within(tabs()).queryByRole('link', { name: 'Music' })).toBeNull()
  })

  it('has no music mode without a music library', async () => {
    spies.list.mockImplementation(async () => [library()])
    renderShell({ route: '/' })
    expect(await within(nav()).findByRole('link', { name: 'Movies' })).toBeInTheDocument()
    expect(within(await browse()).queryByRole('link', { name: 'Music' })).toBeNull()
    expect(within(tabs()).queryByRole('link', { name: 'Music' })).toBeNull()
  })

  it('links home from the logo, named by its word alone', () => {
    spies.list.mockImplementation(async () => [])
    renderShell({ route: '/favourites' })
    const home = screen.getByRole('link', { name: 'Raven' })
    expect(home).toHaveAttribute('href', '/')
    expect(home.querySelector('img')).toHaveAttribute('src', '/brand/raven-mark-on-dark.svg')
  })

  it('leads with the logo, then Home, a house, marked on the page it opens on', () => {
    spies.list.mockImplementation(async () => [])
    renderShell({ route: '/' })
    const [brand, first] = within(nav()).getAllByRole('link')
    expect(brand).toBe(logo())
    expect(first).toHaveAccessibleName('Home')
    expect(first).toHaveAttribute('href', '/')
    expect(first).toHaveAttribute('aria-current', 'page')
    expect(first && iconOf(first)).toBe('home')
    expect(within(nav()).getByRole('link', { name: 'Libraries' })).not.toHaveAttribute(
      'aria-current',
    )
  })

  it('marks Libraries, not Home, on the list of libraries', () => {
    spies.list.mockImplementation(async () => [])
    renderShell({ route: '/libraries' })
    expect(within(nav()).getByRole('link', { name: 'Libraries' })).toHaveAttribute(
      'aria-current',
      'page',
    )
    expect(within(nav()).getByRole('link', { name: 'Home' })).not.toHaveAttribute('aria-current')
  })

  it('links to the libraries and the favourites, marking the current page', async () => {
    spies.list.mockImplementation(async () => [])
    renderShell({ route: '/favourites' })
    expect(within(nav()).getByRole('link', { name: 'Libraries' })).toHaveAttribute(
      'href',
      '/libraries',
    )
    const favourites = within(await browse()).getByRole('link', { name: 'Favourites' })
    expect(favourites).toHaveAttribute('href', '/favourites')
    expect(favourites).toHaveAttribute('aria-current', 'page')
    expect(within(nav()).getByRole('link', { name: 'Libraries' })).not.toHaveAttribute(
      'aria-current',
    )
  })

  it('leads with the logo, Home and Favourites, then the pinned libraries, with Libraries, Streams, Bug reports, Notifications, Settings and Shortcuts last', async () => {
    spies.list.mockImplementation(async () => [library({ id: 3, name: 'Movies' })])
    renderShell({ route: '/' })
    await within(nav()).findByRole('link', { name: 'Movies' })
    expect(
      within(nav())
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual([
      'Raven',
      'Home',
      'Studios',
      'Movies',
      'Libraries',
      'Admin',
      'Curate',
      'Streams',
      'Bug reports',
      'Everyone’s history',
      'Play history',
      'Notifications',
      'Settings',
      'Shortcuts',
      'Design',
    ])
  })

  it('leaves Streams and Bug reports out of the menus and the tab bar while the admin lock is on', async () => {
    spies.list.mockImplementation(async () => [])
    renderShell({
      route: APP_PATHS.home,
      adminLock: { state: ADMIN_LOCK_STATES.on, available: true },
      account: null,
    })
    expect(await within(nav()).findByRole('link', { name: 'Settings' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Streams' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Bug reports' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Reports' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Admin' })).toBeNull()
  })

  it('opens a page a link leads to at its top', async () => {
    spies.list.mockImplementation(async () => [])
    const scroll = spyOn(window, 'scrollTo').mockImplementation(() => undefined)
    renderShell({ route: '/' })
    expect(scroll).not.toHaveBeenCalled()
    await userEvent.click(within(await browse()).getByRole('link', { name: 'Favourites' }))
    expect(scroll).toHaveBeenCalledWith({ top: 0 })
    scroll.mockRestore()
  })

  it("marks a pinned library's own link, not Libraries, while it is open", async () => {
    spies.list.mockImplementation(async () => [library({ id: 3, name: 'Movies' })])
    renderShell({ route: '/libraries/3' })
    const movies = await within(nav()).findByRole('link', { name: 'Movies' })
    expect(movies).toHaveAttribute('aria-current', 'page')
    expect(within(nav()).getByRole('link', { name: 'Libraries' })).not.toHaveAttribute(
      'aria-current',
    )
  })

  it("gives each pinned library its type's icon", async () => {
    spies.list.mockImplementation(async () =>
      isLibraryKind.values.map((kind, index) =>
        library({ id: index + 1, name: kind, settings: { ...library().settings, kind } }),
      ),
    )
    renderShell({ route: '/' })
    const pinned = await within(nav()).findByRole('list', { name: 'Pinned' })
    expect(within(pinned).getAllByRole('link').map(iconOf)).toEqual([
      'film',
      'tv',
      'filmSpark',
      'tvSpark',
      'filmHeart',
      'tvHeart',
      'globe',
      'trophy',
      'youtube',
      'video',
      'music',
      'audiobook',
    ])
  })

  it('gives a pinned library the icon it picked, whatever its type', async () => {
    spies.list.mockImplementation(async () => [
      library({
        id: 1,
        name: 'UFC',
        settings: { ...library().settings, kind: 'sports', icon: 'octagon' },
      }),
      library({ id: 2, name: 'Music', settings: { ...library().settings, icon: 'disc' } }),
    ])
    renderShell({ route: '/' })
    const pinned = await within(nav()).findByRole('list', { name: 'Pinned' })
    expect(within(pinned).getAllByRole('link').map(iconOf)).toEqual(['octagon', 'disc'])
  })

  it("keeps a locked library's type icon, with a lock on it, whatever its type", async () => {
    spies.list.mockImplementation(async () =>
      isLibraryKind.values.map((kind, index) =>
        library({
          id: index + 1,
          name: kind,
          settings: { ...library().settings, kind, locked: true },
        }),
      ),
    )
    renderShell({ route: '/' })
    const pinned = await within(nav()).findByRole('list', { name: 'Pinned' })
    expect(within(pinned).getAllByRole('link').map(iconsOf)).toEqual(
      isLibraryKind.values.map((kind) => [KINDS[kind].icon, 'lock']),
    )
    expect(
      within(pinned)
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual(isLibraryKind.values.map((kind) => `${kind} (locked)`))
  })

  it('says a locked library is locked in its tooltip once the menu collapses', async () => {
    spies.list.mockImplementation(async () => [
      library({ id: 1, name: 'Tutorials', settings: { ...library().settings, locked: true } }),
      library({ id: 2, name: 'Clips' }),
    ])
    renderShell({ route: '/' })
    await within(nav()).findByRole('link', { name: 'Tutorials (locked)' })
    await userEvent.click(toggle())
    await userEvent.hover(within(nav()).getByRole('link', { name: 'Tutorials (locked)' }))
    expect(
      await screen.findByText('Tutorials (locked)', { selector: '[aria-hidden]' }),
    ).toBeVisible()
    expect(iconsOf(within(nav()).getByRole('link', { name: 'Clips' }))).toEqual(['video'])
    await userEvent.click(toggle())
  })

  it('collapses to its icons with the toggle, keeping every link named', async () => {
    spies.list.mockImplementation(async () => [library({ id: 3, name: 'Movies' })])
    renderShell({ route: '/' })
    await within(nav()).findByRole('link', { name: 'Movies' })
    expect(toggle()).toHaveAttribute('aria-expanded', 'true')

    await userEvent.click(toggle())
    expect(toggle()).toHaveAttribute('aria-expanded', 'false')
    const movies = within(nav()).getByRole('link', { name: 'Movies' })
    expect(movies).not.toHaveAttribute('title')
    await userEvent.hover(movies)
    expect(screen.getByText('Movies', { selector: '[aria-hidden]' })).toBeInTheDocument()
    await userEvent.unhover(movies)
    expect(screen.queryByText('Movies', { selector: '[aria-hidden]' })).toBeNull()
    expect(useSideMenu.getState().collapsed).toBe(true)

    await userEvent.click(toggle())
    expect(toggle()).toHaveAttribute('aria-expanded', 'true')
    await userEvent.hover(within(nav()).getByRole('link', { name: 'Home' }))
    expect(screen.queryByText('Home', { selector: '[aria-hidden]' })).toBeNull()
  })

  it('folds Shortcuts and Design with Manage, then opens Shortcuts when restored', async () => {
    spies.list.mockImplementation(async () => [])
    renderShell({ route: '/' })
    const shortcuts = await within(nav()).findByRole('link', { name: 'Shortcuts' })
    expect(shortcuts).toHaveAttribute('href', PAGE_PATHS.shortcuts)
    expect(iconOf(shortcuts)).toBe('keyboard')
    await userEvent.click(within(nav()).getByRole('button', { name: 'Manage' }))
    expect(within(nav()).queryByRole('link', { name: 'Shortcuts' })).toBeNull()
    await userEvent.click(within(nav()).getByRole('button', { name: 'Manage' }))
    expect(within(nav()).getByRole('link', { name: 'Shortcuts' })).toBeInTheDocument()
  })

  it('lays the browsing places along the top of the page, marking the current one', async () => {
    spies.list.mockImplementation(async () => [])
    renderShell({ route: '/favourites' })
    const places = await browse()
    expect(
      within(places)
        .getAllByRole('link')
        .map((link) => [link.textContent, link.getAttribute('href')]),
    ).toEqual([
      ['Continue watching', '/continue-watching'],
      ['Binge', '/binge'],
      ['Requests', '/coming-soon'],
      ['Favourites', '/favourites'],
    ])
    expect(within(places).getAllByRole('link').map(iconOf)).toEqual([
      'continue',
      'popcorn',
      'calendar',
      'heart',
    ])
    expect(within(places).getByRole('link', { name: 'Favourites' })).toHaveAttribute(
      'aria-current',
      'page',
    )
    expect(within(nav()).queryByRole('button', { name: 'Browse' })).toBeNull()
  })

  it('keeps the browsing places to their icons on a medium screen, each still named', async () => {
    spies.media.mockImplementation(screenOf(SCREEN_SIZES.medium))
    spies.list.mockImplementation(async () => [])
    renderShell({ route: '/' })
    const binge = within(await browse()).getByRole('link', { name: 'Binge' })
    expect(binge.querySelector('.visually-hidden')).toHaveTextContent('Binge')
  })

  it('starts with Manage folded away', async () => {
    useSideMenu.setState(useSideMenu.getInitialState(), true)
    spies.list.mockImplementation(async () => [library({ id: 3, name: 'Movies' })])
    renderShell({ route: '/' })
    await within(nav()).findByRole('link', { name: 'Movies' })
    expect(within(nav()).getByRole('button', { name: 'Manage' })).toHaveAttribute(
      'aria-expanded',
      'false',
    )
    expect(within(nav()).queryByRole('link', { name: 'Settings' })).toBeNull()
  })

  it('folds Libraries to Settings away under Manage, open or down to its icons, and keeps it so', async () => {
    spies.list.mockImplementation(async () => [library({ id: 3, name: 'Movies' })])
    renderShell({ route: '/' })
    await within(nav()).findByRole('link', { name: 'Movies' })
    const manage = within(nav()).getByRole('button', { name: 'Manage' })
    expect(manage).toHaveAttribute('aria-expanded', 'true')
    expect(within(nav()).getByRole('link', { name: 'Settings' })).toBeVisible()

    await userEvent.click(manage)
    expect(manage).toHaveAttribute('aria-expanded', 'false')
    expect(within(nav()).queryByRole('link', { name: 'Libraries' })).toBeNull()
    expect(within(nav()).queryByRole('link', { name: 'Settings' })).toBeNull()
    expect(within(nav()).getByRole('link', { name: 'Movies' })).toBeInTheDocument()
    expect(useSideMenu.getState().isManageOpen).toBe(false)

    await userEvent.click(toggle())
    const folded = within(nav()).getByRole('button', { name: 'Manage' })
    expect(folded).toHaveAttribute('aria-expanded', 'false')
    await userEvent.click(folded)
    expect(within(nav()).getByRole('link', { name: 'Settings' })).toBeInTheDocument()
    expect(useSideMenu.getState().isManageOpen).toBe(true)
    await userEvent.click(toggle())
  })

  it("shows raven's version beside the toggle while the menu is open", async () => {
    spies.list.mockImplementation(async () => [])
    renderShell({ route: '/' })
    expect(within(nav()).getByText(`v${ravenVersion}`)).toBeInTheDocument()

    await userEvent.click(toggle())
    expect(within(nav()).queryByText(`v${ravenVersion}`)).toBeNull()
  })

  it('opens the first four pinned libraries with 1 to 4, but not while typing', async () => {
    spies.list.mockImplementation(async () =>
      [1, 2, 3, 4, 5].map((id) => library({ id, name: `Library ${id}` })),
    )
    renderShell({ route: '/search' })
    const pinned = await within(nav()).findByRole('list', { name: 'Pinned' })
    expect(
      within(pinned)
        .getAllByRole('link')
        .map((link) => link.getAttribute('aria-keyshortcuts')),
    ).toEqual(['1', '2', '3', '4', null])

    await userEvent.type(screen.getByRole('textbox', { name: 'Search' }), '3')
    expect(screen.queryByText('library')).toBeNull()
    await userEvent.click(document.body)
    await userEvent.keyboard('3')
    expect(await screen.findByText('library')).toBeInTheDocument()
    expect(within(pinned).getByRole('link', { name: /Library 3/ })).toHaveAttribute(
      'aria-current',
      'page',
    )
    await userEvent.keyboard('5')
    expect(within(pinned).getByRole('link', { name: /Library 3/ })).toHaveAttribute(
      'aria-current',
      'page',
    )
  })

  it('collapses and expands with B, but not while typing or with a modifier held', async () => {
    spies.list.mockImplementation(async () => [])
    renderShell({ route: '/search' })
    await userEvent.keyboard('b')
    expect(toggle()).toHaveAttribute('aria-expanded', 'false')
    await userEvent.keyboard('B')
    expect(toggle()).toHaveAttribute('aria-expanded', 'true')

    await userEvent.keyboard('{Control>}b{/Control}')
    expect(toggle()).toHaveAttribute('aria-expanded', 'true')
    await userEvent.type(screen.getByRole('textbox', { name: 'Search' }), 'bb')
    expect(toggle()).toHaveAttribute('aria-expanded', 'true')
  })

  it('reads the libraries again when the server says one changed or comes back, and hangs up on leaving', async () => {
    spies.list.mockImplementation(async () => [library({ id: 3, name: 'Movies' })])
    const shell = renderShell({ route: '/' })
    await within(nav()).findByRole('link', { name: 'Movies' })
    expect(spies.list).toHaveBeenCalledTimes(1)
    const [stream] = FakeEventSource.opened
    expect(stream?.url).toBe('/api/events')

    spies.list.mockImplementation(async () => [library({ id: 3, name: 'Films' })])
    stream?.send({ type: 'library', libraryId: 3 })
    await within(nav()).findByRole('link', { name: 'Films' })

    spies.list.mockImplementation(async () => [library({ id: 3, name: 'Features' })])
    stream?.reconnect()
    await within(nav()).findByRole('link', { name: 'Features' })

    shell.unmount()
    expect(stream?.closed).toBe(true)
  })

  it('heads the pinned libraries while open, leaving a rule in their place once collapsed', async () => {
    spies.list.mockImplementation(async () => [library({ id: 3, name: 'Movies' })])
    renderShell({ route: '/' })
    await within(nav()).findByRole('link', { name: 'Movies' })
    expect(within(nav()).getByText('Pinned')).toBeInTheDocument()
    expect(within(logo()).getByText('Raven')).not.toHaveClass('visually-hidden')

    await userEvent.click(toggle())
    expect(within(nav()).queryByText('Pinned')).toBeNull()
    expect(within(nav()).getByRole('list', { name: 'Pinned' })).toBeInTheDocument()
    expect(within(logo()).getByText('Raven')).toHaveClass('visually-hidden')
  })

  describe("with the account's second server", () => {
    const withMeleys = () => {
      spies.servers.mockImplementation(async () => [meleysRow()])
      spies.list.mockImplementation(async () => [
        library({ id: 3, name: 'Movies' }),
        library({ id: 4, name: 'Shows' }),
      ])
      spies.meleys.mockImplementation(async () => [
        library({ id: 3, name: 'Movies' }),
        library({ id: 8, name: 'Concerts' }),
      ])
      spies.pins.mockImplementation(async () => [
        pin({ libraryId: 3 }),
        pin({ serverId: MELEYS_ID, libraryId: 8 }),
        pin({ serverId: MELEYS_ID, libraryId: 3 }),
        // Deleted on Meleys since it was pinned: it is left out.
        pin({ serverId: MELEYS_ID, libraryId: 99 }),
      ])
    }

    afterEach(() => {
      spies.servers.mockImplementation(async () => [])
      spies.meleys.mockReset()
      spies.pins.mockImplementation(pinEveryListed)
    })

    it("lists the pins on every server in the account's order, each with its server's name", async () => {
      withMeleys()
      renderShell({ route: APP_PATHS.home })
      await within(nav()).findByRole('link', { name: /Concerts/ })
      const pinned = within(nav()).getByRole('list', { name: 'Pinned' })
      const host = window.location.host
      expect(
        within(pinned)
          .getAllByRole('link')
          .map((link) => link.textContent),
      ).toEqual([`Movieson ${host}`, 'Concertson Meleys', 'Movieson Meleys'])
    })

    it('switches to a pin on another server as it opens it', async () => {
      withMeleys()
      renderShell({ route: APP_PATHS.home })
      await userEvent.click(await within(nav()).findByRole('link', { name: 'Concerts on Meleys' }))
      expect(useActiveServer.getState().active).toEqual({
        serverId: MELEYS_ID,
        origin: MELEYS_ORIGIN,
      })
      expect(screen.getByText('library')).toBeInTheDocument()
    })

    it('marks the server in use in the switcher, and switches home from another', async () => {
      withMeleys()
      useActiveServer.getState().choose({ serverId: MELEYS_ID, origin: MELEYS_ORIGIN })
      renderShell({ route: APP_PATHS.libraries })
      await userEvent.click(await within(nav()).findByRole('button', { name: 'Server: Meleys' }))
      const menu = screen.getByRole('menu', { name: 'Servers' })
      expect(within(menu).getByRole('menuitemradio', { name: 'Meleys' })).toHaveAttribute(
        'aria-checked',
        'true',
      )
      await userEvent.click(within(menu).getByRole('menuitemradio', { name: window.location.host }))
      expect(useActiveServer.getState().active).toBeNull()
      expect(screen.getByText('home')).toBeInTheDocument()
    })

    it("inside Raven, reads another server's pins through main and offers the switch", async () => {
      withMeleys()
      const concerts = [library({ id: 8, name: 'Concerts' })]
      const client = fakeClient({
        request: async (request) =>
          request.type === DESKTOP_REQUESTS.serverLibraries
            ? { type: DESKTOP_REPLIES.libraries, libraries: concerts }
            : { type: DESKTOP_REPLIES.done },
      })
      asDesktop(client)
      renderShell({ route: APP_PATHS.home })
      expect(
        await within(nav()).findByRole('link', { name: 'Concerts on Meleys' }),
      ).toBeInTheDocument()
      expect(within(nav()).getByRole('button', { name: 'Server: raven' })).toBeInTheDocument()
      expect(spies.meleys).not.toHaveBeenCalled()
      expect(client.request).toHaveBeenCalledWith({
        type: DESKTOP_REQUESTS.serverLibraries,
        serverId: MELEYS_ID,
      })
    })

    it('names no server under a pin, and offers no switch, with one server', async () => {
      spies.list.mockImplementation(async () => [library({ id: 3, name: 'Movies' })])
      renderShell({ route: APP_PATHS.home })
      expect(await within(nav()).findByRole('link', { name: 'Movies' })).toBeInTheDocument()
      expect(within(nav()).queryByRole('button', { name: /^Server:/ })).toBeNull()
    })
  })

  it('has no Pinned heading with nothing pinned', () => {
    spies.list.mockImplementation(async () => [])
    renderShell({ route: '/' })
    expect(within(nav()).queryByText('Pinned')).toBeNull()
  })

  it('keeps to its icons on a medium screen, where the toggle and B step aside', async () => {
    spies.media.mockImplementation(screenOf(SCREEN_SIZES.medium))
    spies.list.mockImplementation(async () => [
      library({ id: 1, name: 'Tutorials', settings: { ...library().settings, locked: true } }),
    ])
    renderShell({ route: '/' })
    await within(nav()).findByRole('link', { name: 'Tutorials (locked)' })
    await userEvent.hover(within(nav()).getByRole('link', { name: 'Tutorials (locked)' }))
    expect(
      screen.getByText('Tutorials (locked)', { selector: '[aria-hidden]' }),
    ).toBeInTheDocument()
    expect(within(logo()).getByText('Raven')).toHaveClass('visually-hidden')
    expect(within(nav()).queryByText('Pinned')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Side menu' })).toBeNull()
    expect(screen.queryByRole('complementary', { name: 'Tip' })).toBeNull()
    expect(within(nav()).queryByText(`v${ravenVersion}`)).toBeNull()

    await userEvent.keyboard('b')
    expect(useSideMenu.getState().collapsed).toBe(false)
  })

  it('gives a phone Home, Binge, Favourites, Libraries and More in a tab bar', () => {
    spies.list.mockImplementation(async () => [])
    renderShell({ route: '/favourites' })
    const links = within(tabs()).getAllByRole('link')
    expect(links.map((link) => [link.textContent, link.getAttribute('href')])).toEqual([
      ['Home', '/'],
      ['Binge', '/binge'],
      ['Favourites', '/favourites'],
      ['Libraries', '/libraries'],
    ])
    expect(links.map(iconOf)).toEqual(['home', 'popcorn', 'heart', 'libraries'])
    expect(within(tabs()).getByRole('button', { name: 'More' })).toHaveAttribute(
      'aria-expanded',
      'false',
    )
    expect(within(tabs()).getByRole('link', { name: 'Favourites' })).toHaveAttribute(
      'aria-current',
      'page',
    )
    expect(within(tabs()).getByRole('link', { name: 'Home' })).not.toHaveAttribute('aria-current')
  })

  it('marks Libraries in the tab bar on any library, a pinned one too', async () => {
    spies.list.mockImplementation(async () => [library({ id: 3, name: 'Movies' })])
    renderShell({ route: '/libraries/3' })
    await within(nav()).findByRole('link', { name: 'Movies' })
    expect(within(tabs()).getByRole('link', { name: 'Libraries' })).toHaveAttribute(
      'aria-current',
      'page',
    )
    expect(within(nav()).getByRole('link', { name: 'Libraries' })).not.toHaveAttribute(
      'aria-current',
    )
  })

  it('puts the search through every library over every page', () => {
    spies.list.mockImplementation(async () => [])
    renderShell({ route: '/libraries' })
    expect(
      within(screen.getByRole('main')).getByRole('combobox', { name: 'Search every library' }),
    ).toHaveAttribute('placeholder', 'Search every library')
  })

  it('puts the theme button in the corner of every page', async () => {
    spies.list.mockImplementation(async () => [])
    renderShell({ route: '/libraries' })
    const theme = within(screen.getByRole('main')).getByRole('button', { name: 'Theme' })
    await userEvent.click(theme)
    expect(screen.getByRole('menu', { name: 'Theme' })).toBeInTheDocument()
  })

  it('has no account button while accounts are off', () => {
    spies.list.mockImplementation(async () => [])
    renderShell({ route: APP_PATHS.libraries, account: null })
    expect(screen.queryByRole('button', { name: 'Account' })).toBeNull()
  })

  it('puts the account button, with Sign out, after the theme button for whoever is signed in', async () => {
    spies.list.mockImplementation(async () => [])
    renderShell({ route: '/libraries', account: fakeAccount() })
    const main = within(screen.getByRole('main'))
    const [theme, account] = main.getAllByRole('button')
    expect(theme).toHaveAccessibleName('Theme')
    expect(account).toHaveAccessibleName('Account')
    await userEvent.click(main.getByRole('button', { name: 'Account' }))
    expect(screen.getByRole('menuitem', { name: 'Sign out' })).toBeInTheDocument()
  })

  it('adds Downloads over Settings inside Raven, the downloads under way counted', async () => {
    spies.list.mockImplementation(async () => [])
    asDesktop(downloadsMain({ downloads: [viewOf(), viewOf({ downloadId: DL_2 })] }))
    renderShell({ route: '/' })
    const downloads = await within(nav()).findByRole('link', { name: 'Downloads (2 in progress)' })
    expect(downloads).toHaveAttribute('href', DESKTOP_PATHS.downloads)
    expect(within(downloads).getByText('2')).toHaveAttribute('aria-hidden', 'true')
    expect(
      within(nav())
        .getAllByRole('link')
        .map((link) => link.getAttribute('href')),
    ).toEqual([
      '/',
      '/',
      '/studios',
      '/libraries',
      '/admin',
      '/curate',
      '/streams',
      '/reports',
      '/history/everyone',
      '/history',
      '/notifications',
      DESKTOP_PATHS.downloads,
      PAGE_PATHS.settings,
      PAGE_PATHS.shortcuts,
      APP_PATHS.design,
    ])
    await userEvent.click(within(tabs()).getByRole('button', { name: 'More' }))
    expect(
      within(screen.getByRole('dialog', { name: 'More' }))
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual([
      'Search',
      'Studios',
      'Requests',
      'Play history',
      'Notifications',
      'Downloads',
      'Settings',
      'Admin',
      'Curate',
      'Streams',
      'Reports',
    ])
  })

  it("leaves a locked library's downloads under way out of the badge until its PIN is entered", async () => {
    spies.list.mockImplementation(async () => [])
    const lock = spyOn(api, 'getLock').mockImplementation(async () => ({
      available: true,
      unlocked: false,
    }))
    const secret = viewOf({
      downloadId: DL_2,
      library: { id: 3, name: 'Home videos', isPrivate: true },
    })
    asDesktop(downloadsMain({ downloads: [viewOf(), secret] }))
    renderShell({ route: '/' })
    expect(
      await within(nav()).findByRole('link', { name: 'Downloads (1 in progress)' }),
    ).toBeInTheDocument()
    cleanup()
    lock.mockImplementation(async () => ({ available: true, unlocked: true }))
    asDesktop(downloadsMain({ downloads: [viewOf(), secret] }))
    renderShell({ route: '/' })
    expect(
      await within(nav()).findByRole('link', { name: 'Downloads (2 in progress)' }),
    ).toBeInTheDocument()
    lock.mockRestore()
  })

  describe('while people are streaming', () => {
    // Two people on three screens, and one who only downloads.
    const TWO_PEOPLE = [
      liveStream({ id: 'one', viewer: 'mara@example.com' }),
      liveStream({ id: 'two', viewer: 'mara@example.com', device: 'Apple TV' }),
      liveStream({ id: 'three', viewer: 'theo@example.com' }),
      liveDownload({ id: 'four', viewer: 'iris@example.com' }),
    ]

    beforeEach(() => {
      spies.list.mockImplementation(async () => [])
      spies.streams.mockImplementation(async () => TWO_PEOPLE)
    })

    it("counts them in the corner, first and as the way to Streams, and on the menu's Streams", async () => {
      renderShell({ route: APP_PATHS.home })
      const pill = await screen.findByRole('link', {
        name: '2 people streaming. Open Streams',
      })
      expect(pill).toHaveAttribute('href', APP_PATHS.streams)
      expect(pill).toHaveTextContent('2 streaming')
      expect(pill.nextElementSibling).toContainElement(
        screen.getByRole('button', { name: 'Theme' }),
      )
      const streams = within(nav()).getByRole('link', { name: 'Streams (2 people streaming)' })
      expect(within(streams).getByText('2')).toHaveAttribute('aria-hidden', 'true')
    })

    it('puts the count on the Manage heading while it is folded, open or down to its icons', async () => {
      useSideMenu.setState({ isManageOpen: false })
      renderShell({ route: APP_PATHS.home })
      const folded = await within(nav()).findByRole('button', {
        name: 'Manage (2 people streaming)',
      })
      expect(within(folded).getByText('2')).toHaveAttribute('aria-hidden', 'true')

      await userEvent.click(toggle())
      const narrow = within(nav()).getByRole('button', { name: 'Manage (2 people streaming)' })
      await userEvent.click(narrow)
      const open = within(nav()).getByRole('button', { name: 'Manage' })
      expect(within(open).queryByText('2')).toBeNull()
      expect(
        within(nav()).getByRole('link', { name: 'Streams (2 people streaming)' }),
      ).toBeInTheDocument()
      await userEvent.click(toggle())
    })

    it('never asks for a member, and shows them nothing', async () => {
      renderShell({ route: APP_PATHS.home, account: fakeAccount({ isOwner: false }) })
      expect(await within(nav()).findByRole('link', { name: 'Settings' })).toBeInTheDocument()
      expect(screen.queryByRole('link', { name: /streaming/ })).toBeNull()
      expect(spies.streams).not.toHaveBeenCalled()
    })
  })

  it('shows no count with nobody streaming', async () => {
    spies.list.mockImplementation(async () => [])
    renderShell({ route: APP_PATHS.home })
    await waitFor(() => expect(spies.streams).toHaveBeenCalled())
    expect(screen.queryByRole('link', { name: /streaming/ })).toBeNull()
    expect(within(nav()).getByRole('link', { name: 'Streams' })).toHaveTextContent(/^Streams$/)
  })

  it('has no badge with nothing under way, and no Downloads in a browser', async () => {
    spies.list.mockImplementation(async () => [])
    asDesktop(
      downloadsMain({ downloads: [viewOf({ status: { kind: DOWNLOAD_STATUS_KINDS.ready } })] }),
    )
    renderShell({ route: '/' })
    expect(await within(nav()).findByRole('link', { name: 'Downloads' })).toBeInTheDocument()
    cleanup()
    useDesktopBridge.setState({ desktop: null })
    useAppHostStore.setState({ host: APP_HOST_OF[APP_HOSTS.browser] })
    useDownloadsHostStore.setState({ host: null })
    renderShell({ route: '/' })
    expect(within(nav()).queryByRole('link', { name: 'Downloads' })).toBeNull()
  })

  it('offers Downloads in a browser that keeps downloads', async () => {
    spies.list.mockImplementation(async () => [])
    const { engine } = await fakeEngine()
    asBrowserDownloads(engine)
    renderShell({ route: '/' })
    expect(await within(nav()).findByRole('link', { name: 'Downloads' })).toHaveAttribute(
      'href',
      DESKTOP_PATHS.downloads,
    )
    await userEvent.click(within(tabs()).getByRole('button', { name: 'More' }))
    const sheet = within(screen.getByRole('dialog', { name: 'More' }))
    expect(sheet.getByRole('link', { name: 'Downloads' })).toBeInTheDocument()
  })

  it('keeps only Downloads and what needs no server in a browser that cannot reach it', async () => {
    const { engine } = await fakeEngine()
    asBrowserDownloads(engine)
    useServerReach.setState({ isOffline: true })
    renderShell({ route: '/libraries' })
    expect(
      within(tabs())
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual(['Downloads', 'Settings'])
    expect(within(nav()).getByRole('link', { name: 'Downloads' })).toBeInTheDocument()
    expect(within(nav()).queryByRole('link', { name: 'Home' })).toBeNull()
  })

  it('keeps only what needs no server while Raven cannot reach it', () => {
    asDesktop(downloadsMain())
    useServerReach.setState({ isOffline: true })
    renderShell({ route: '/libraries' })
    expect(
      within(nav())
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual(['Raven', 'Downloads', 'Settings', 'Shortcuts', 'Design'])
    expect(
      within(tabs())
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual(['Downloads', 'Settings'])
    expect(screen.queryByRole('combobox')).toBeNull()
    expect(
      within(screen.getByRole('main')).getByRole('button', { name: 'Theme' }),
    ).toBeInTheDocument()
    expect(spies.list).not.toHaveBeenCalled()
    expect(FakeEventSource.opened).toEqual([])
  })
})
