import { beforeEach, describe, expect, it, jest } from '@jest/globals'
import { DATE_FORMATS, type FetchLike } from '@raven/core'
import type { ApiForProps } from '@raven/native'
import type * as Native from '@raven/native'
import type * as Headless from '@raven/native/headless'
import { RAVEN_SERVER } from '@raven/native/headless'
import { PIN_LIST_COPY, SETTING_ROWS } from '@raven/ui/headless'
import { fireEvent, screen, waitFor } from '@testing-library/react-native'

import { useAccountSession } from '@/account/session'
import { APP_ROUTES } from '@/routes'
import { SETTINGS_COPY } from '@/screens/settings/copy'
import { ServersSection } from '@/screens/settings/ServersSection'
import { useActiveServer } from '@/stores/activeServer'
import {
  type AccountData,
  HOME_SERVER_ID,
  MELEYS,
  accountDataOf,
  accountFetchOf,
  meleysRow,
  signInTestAccount,
} from '@/test/accountData'
import { answerSheetShown } from '@/test/actionSheet'
import { FILMS, SERIES, homeApi } from '@/test/homeServer'
import { NATIVE_EVENTS } from '@/test/nativeEvents'
import { createScreenClient, renderScreen, untilSettled } from '@/test/renderScreen'

const mockDismissTo = jest.fn()
const mockApiOf = (server: Headless.AppServer) => ({
  ...homeApi(server),
  listLibraries: async () => [FILMS, SERIES],
})
let mockAccount: AccountData = accountDataOf()
const mockAccountFetch: FetchLike = (url, init) => accountFetchOf(mockAccount)(url, init)

jest.mock('expo-router', () => ({
  useRouter: () => ({ back: jest.fn(), canGoBack: () => true, dismissTo: mockDismissTo }),
}))
jest.mock('@raven/native', () => ({
  ...jest.requireActual<typeof Native>('@raven/native'),
  apiFor: ({ server }: ApiForProps) => mockApiOf(server),
  openFetch: ((url, init) => mockAccountFetch(url, init)) satisfies FetchLike,
  cookieJar: { read: async () => ({}), forget: async () => {} },
  secretStore: {
    getItemAsync: async () => null,
    setItemAsync: async () => {},
    deleteItemAsync: async () => {},
  },
}))

const ROWS = SETTING_ROWS.servers
const COPY = SETTINGS_COPY.server

// Another server, not yet on the account, which answers its health with its own id.
const CARAXES_ORIGIN = 'https://caraxes.example'
const CARAXES_ID = '6e7f8091-a2b3-4c4d-9e5f-60718293a4b5'

const serverNames = () => useActiveServer.getState().servers.map(({ name }) => name)

let client = createScreenClient()

const openServers = async () => {
  await renderScreen({ ui: <ServersSection />, client })
  await untilSettled(client)
}

type DoProps = { server: string; action: string }

// Opens a server's menu and answers its sheet.
const doTo = async ({ server, action }: DoProps) => {
  const sheets = answerSheetShown({ answer: action })
  await fireEvent.press(await screen.findByRole('button', { name: COPY.more(server) }))
  return sheets
}

// Opens the field a new server's address goes in, and sends one.
const addServer = async (address: string) => {
  await fireEvent.changeText(screen.getByLabelText(COPY.address), address)
  const [, send] = screen.getAllByRole('button', { name: ROWS.addShort })
  if (send === undefined) throw new Error('No field to send')
  await fireEvent.press(send)
}

const openField = async () => {
  await screen.findByText(MELEYS.name)
  await fireEvent.press(screen.getByRole('button', { name: ROWS.addShort }))
}

describe('Servers and libraries', () => {
  beforeEach(() => {
    jest.restoreAllMocks()
    mockDismissTo.mockClear()
    client = createScreenClient()
    useActiveServer.setState({
      home: RAVEN_SERVER,
      servers: [RAVEN_SERVER],
      activeId: RAVEN_SERVER.id,
      homeServerId: null,
      homeName: null,
    })
    mockAccount = accountDataOf({ rows: [meleysRow()], health: { [CARAXES_ORIGIN]: CARAXES_ID } })
    signInTestAccount()
  })

  it("reads the account's servers as it opens: home first, in use, then the account's", async () => {
    await openServers()
    expect(await screen.findByText(MELEYS.origin)).toBeTruthy()
    expect(screen.getByText(COPY.homeAt(RAVEN_SERVER.origin))).toBeTruthy()
    expect(screen.getByText(ROWS.inUse)).toBeTruthy()
    expect(serverNames()).toEqual([RAVEN_SERVER.name, MELEYS.name])
    expect(useActiveServer.getState().homeServerId).toBe(HOME_SERVER_ID)
  })

  it('renames home like any other and never offers to remove it', async () => {
    await openServers()
    await screen.findByText(MELEYS.name)
    const [home] = await doTo({ server: RAVEN_SERVER.name, action: SETTINGS_COPY.cancel })
    expect(home?.options).toEqual([COPY.rename, SETTINGS_COPY.cancel])
    const [meleys] = await doTo({ server: MELEYS.name, action: SETTINGS_COPY.cancel })
    expect(meleys?.options).toEqual([COPY.rename, COPY.remove, SETTINGS_COPY.cancel])
  })

  it('switches to another server and opens its Home', async () => {
    await openServers()
    await fireEvent.press(await screen.findByRole('button', { name: COPY.switchTo(MELEYS.name) }))
    expect(useActiveServer.getState().activeId).toBe(MELEYS.id)
    expect(mockDismissTo).toHaveBeenCalledWith(APP_ROUTES.home)
  })

  it('adds a server by its address once it answers with its id', async () => {
    await openServers()
    await openField()
    await addServer(CARAXES_ORIGIN)
    expect(await screen.findByText(CARAXES_ORIGIN)).toBeTruthy()
    expect(mockAccount.rows.map(({ serverId }) => serverId)).toContain(CARAXES_ID)
    expect(screen.queryByLabelText(COPY.address)).toBeNull()
  })

  it('refuses a server already on the list, and one that does not answer, saying why', async () => {
    await openServers()
    await openField()
    await addServer(MELEYS.origin)
    expect(await screen.findByText(COPY.problems.listed)).toBeTruthy()
    await addServer('https://quiet.example')
    expect(await screen.findByText(COPY.problems.unreachable)).toBeTruthy()
    expect(mockAccount.rows).toHaveLength(1)
  })

  it("renames one of the account's servers", async () => {
    await openServers()
    await doTo({ server: MELEYS.name, action: COPY.rename })
    await fireEvent.changeText(screen.getByLabelText(COPY.newName(MELEYS.name)), 'Attic')
    await fireEvent.press(screen.getByRole('button', { name: COPY.save }))
    expect(await screen.findByText('Attic')).toBeTruthy()
    expect(mockAccount.rows[0]?.name).toBe('Attic')
  })

  it('renames home on the account, by its own id, so every device wears the name', async () => {
    await openServers()
    await screen.findByText(MELEYS.name)
    await doTo({ server: RAVEN_SERVER.name, action: COPY.rename })
    await fireEvent.changeText(screen.getByLabelText(COPY.newName(RAVEN_SERVER.name)), 'Vhagar')
    await fireEvent.press(screen.getByRole('button', { name: COPY.save }))
    expect(await screen.findByText('Vhagar')).toBeTruthy()
    expect(mockAccount.names).toEqual([{ serverId: HOME_SERVER_ID, name: 'Vhagar' }])
  })

  it('removes the server in use and goes back home', async () => {
    await openServers()
    await screen.findByText(MELEYS.name)
    useActiveServer.getState().activate(MELEYS.id)
    await doTo({ server: MELEYS.name, action: COPY.remove })
    await waitFor(() => expect(serverNames()).toEqual([RAVEN_SERVER.name]))
    expect(useActiveServer.getState().activeId).toBe(RAVEN_SERVER.id)
    expect(mockAccount.rows).toEqual([])
  })

  it('goes back home when the server in use has left the account on another device', async () => {
    useActiveServer.setState({ servers: [RAVEN_SERVER, MELEYS], activeId: MELEYS.id })
    mockAccount.rows = []
    await openServers()
    await waitFor(() => expect(useActiveServer.getState().activeId).toBe(RAVEN_SERVER.id))
    expect(serverNames()).toEqual([RAVEN_SERVER.name])
  })

  it('asks for a sign-in before the list can change', async () => {
    useAccountSession.setState({ session: null })
    await openServers()
    expect(await screen.findByText(COPY.signInToAdd)).toBeTruthy()
    expect(screen.queryByRole('button', { name: ROWS.addShort })).toBeNull()
    expect(screen.queryByText(SETTING_ROWS.pins.heading)).toBeNull()
  })

  it('hides the server on pinned libraries, kept on the account beside its other choices', async () => {
    mockAccount.preferences = { showPinServers: true, dateFormat: DATE_FORMATS.dayFirst }
    await openServers()
    const toggle = await screen.findByRole('switch', { name: SETTING_ROWS.pins.showServers })
    await fireEvent(toggle, NATIVE_EVENTS.valueChange, false)
    await waitFor(() =>
      expect(mockAccount.preferences).toEqual({
        showPinServers: false,
        dateFormat: DATE_FORMATS.dayFirst,
      }),
    )
  })

  it('unpins a library from its row', async () => {
    mockAccount.pins = [FILMS, SERIES].map(({ id }) => ({
      serverId: HOME_SERVER_ID,
      libraryId: id,
      pinnedAt: '2026-11-23T10:00:00.000Z',
    }))
    await openServers()
    await fireEvent.press(
      await screen.findByRole('button', { name: PIN_LIST_COPY.unpinName(FILMS.name) }),
    )
    await waitFor(() =>
      expect(mockAccount.pins.map(({ libraryId }) => libraryId)).toEqual([SERIES.id]),
    )
  })
})
