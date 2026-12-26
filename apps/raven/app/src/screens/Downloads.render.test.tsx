import { beforeEach, describe, expect, it, jest } from '@jest/globals'
import {
  APP_CLIENT_CALLS,
  type ApiClient,
  type LockState,
  SERVER_COOKIES,
  createApiClient,
} from '@raven/core'
import { type ApiForProps, cookieJar } from '@raven/native'
import type * as Native from '@raven/native'
import { COOKIE_CHANGES, NOT_FOUND, STATUSES, responseOf } from '@raven/native/testing'
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native'
import { Alert } from 'react-native'

import { DOWNLOAD_COPY } from '@/downloads/copy'
import { DOWNLOAD_STATES } from '@/downloads/downloadEntries'
import { Downloads } from '@/screens/Downloads'
import { useActiveServer } from '@/stores/activeServer'
import { useDownloadProgress } from '@/stores/downloadProgress'
import { useDownloads } from '@/stores/downloads'
import {
  DONE_STATUS,
  SEASON_GROUP,
  SERIES_LIBRARY,
  VAULT_LIBRARY,
  downloadKeyFor,
  recordOf,
  videoEntryOf,
} from '@/test/downloadFixtures'
import { NAS, OTHER } from '@/test/homeServer'
import { createScreenClient, renderScreen, untilSettled } from '@/test/renderScreen'

const HOUR_MS = 3_600_000

const mockServer: { lock: LockState } = { lock: { available: true, unlocked: false } }

// A server that answers the lock alone, so the locks the downloads were filed with stand.
const mockLockServer = (): ApiClient =>
  createApiClient({
    baseUrl: NAS.origin,
    fetch: async (url) =>
      url.endsWith(APP_CLIENT_CALLS.getLock.path)
        ? responseOf({ status: STATUSES.ok, body: mockServer.lock })
        : responseOf(NOT_FOUND),
  })

jest.mock('expo-router', () => ({
  useIsFocused: () => true,
  useRouter: () => ({ push: jest.fn(), back: jest.fn(), canGoBack: () => true }),
}))
jest.mock('@raven/native', () => ({
  ...jest.requireActual<typeof Native>('@raven/native'),
  apiFor: (_props: ApiForProps) => mockLockServer(),
  openEventsFor: () => () => ({ addEventListener: () => {}, close: () => {} }),
}))

const inLibrary = (library: typeof VAULT_LIBRARY) => ({ ...SEASON_GROUP, library })

// A locked library's episode coming in and one it finished, beside an open library's.
const ENTRIES = [
  videoEntryOf({
    id: 1,
    status: { state: DOWNLOAD_STATES.downloading },
    group: inLibrary(VAULT_LIBRARY),
    addedAt: 5,
  }),
  videoEntryOf({ id: 2, status: DONE_STATUS, group: inLibrary(VAULT_LIBRARY) }),
  videoEntryOf({ id: 3, status: DONE_STATUS, group: inLibrary(SERIES_LIBRARY) }),
].map((entry) => ({ ...entry, serverId: NAS.id }))

const HIDDEN_LINE = new RegExp(`^${DOWNLOAD_COPY.inProgress} · 42%`)

const renderDownloads = async () => {
  const client = createScreenClient()
  await renderScreen({ ui: <Downloads />, client })
  await untilSettled(client)
}

// Holds an unlock ending `left` milliseconds from now, as the server signs one.
const holdUnlock = (left: number) =>
  cookieJar.apply({
    serverId: NAS.id,
    changes: {
      [SERVER_COOKIES.unlock]: {
        kind: COOKIE_CHANGES.set,
        value: `${Date.now() + left}.owner.signed`,
      },
    },
  })

// Presses Delete all and answers its alert Delete.
const deleteAll = async () => {
  jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => {
    buttons?.find(({ text }) => text === DOWNLOAD_COPY.deleteDownload)?.onPress?.()
  })
  await fireEvent.press(screen.getByRole('button', { name: DOWNLOAD_COPY.deleteAll }))
}

const heldIds = () => Object.values(useDownloads.getState().entries).map(({ mediaId }) => mediaId)

const expectHidden = () => {
  expect(screen.getByText(HIDDEN_LINE)).toBeTruthy()
  expect(screen.queryAllByText(/Episode 1/)).toEqual([])
  expect(screen.queryAllByText(/Episode 2/)).toEqual([])
  expect(screen.queryAllByText(new RegExp(VAULT_LIBRARY.name))).toEqual([])
}

describe("Downloads and a locked library's", () => {
  beforeEach(async () => {
    await cookieJar.forget(NAS.id)
    mockServer.lock = { available: true, unlocked: false }
    await act(async () => {
      useActiveServer.setState({ servers: [NAS], activeId: NAS.id })
      useDownloads.setState({ entries: recordOf(ENTRIES) })
      const key = downloadKeyFor(1).replace(/^[^/:]+/, NAS.id)
      useDownloadProgress.setState({
        readings: { [key]: { bytes: 42, total: 100 } },
        samples: {},
      })
    })
  })

  it('says only how far they have come while no PIN is in', async () => {
    await renderDownloads()
    expectHidden()
  })

  it('shows them all, and no such line, once the PIN is in', async () => {
    await holdUnlock(HOUR_MS)
    mockServer.lock = { available: true, unlocked: true }
    await renderDownloads()
    expect(screen.queryByText(HIDDEN_LINE)).toBeNull()
    expect(screen.getAllByText(/Episode 1/).length).toBeGreaterThan(0)
  })

  it('hides them where the server has forgotten the unlock this device still holds', async () => {
    await holdUnlock(HOUR_MS)
    await renderDownloads()
    expectHidden()
  })

  it('hides them once the unlock has lapsed, whatever is left in the jar', async () => {
    await holdUnlock(-1)
    mockServer.lock = { available: true, unlocked: true }
    await renderDownloads()
    expectHidden()
  })

  it('stay as Delete all takes the rows on screen', async () => {
    await renderDownloads()
    await deleteAll()
    await waitFor(() => expect(heldIds()).toEqual([1, 2]))
  })

  it("stay on another server, whose lock this server's PIN never opened", async () => {
    const elsewhere = videoEntryOf({ id: 4, status: DONE_STATUS, group: inLibrary(VAULT_LIBRARY) })
    await act(async () => {
      useDownloads.setState({
        entries: recordOf([...ENTRIES, { ...elsewhere, serverId: OTHER.id }]),
      })
    })
    await holdUnlock(HOUR_MS)
    mockServer.lock = { available: true, unlocked: true }
    await renderDownloads()
    await deleteAll()
    await waitFor(() => expect(heldIds()).toEqual([4]))
  })
})
