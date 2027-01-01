import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals'
import { formatBytes } from '@raven/core'
import type { ApiForProps } from '@raven/native'
import type * as Native from '@raven/native'
import type { AppServer } from '@raven/native/headless'
import { SETTING_ROWS } from '@raven/ui/headless'
import { fireEvent, screen, waitFor } from '@testing-library/react-native'
import { Alert, type AlertButton } from 'react-native'

import { DOWNLOAD_COPY } from '@/downloads/copy'
import { DownloadsSection } from '@/screens/settings/DownloadsSection'
import { useActiveServer } from '@/stores/activeServer'
import { useDownloads } from '@/stores/downloads'
import {
  DONE_STATUS,
  SEASON_GROUP,
  SERIES_LIBRARY,
  VAULT_LIBRARY,
  recordOf,
  videoEntryOf,
} from '@/test/downloadFixtures'
import { NAS, homeApi } from '@/test/homeServer'
import { createScreenClient, renderScreen, untilIdle } from '@/test/renderScreen'

const mockApi = (server: AppServer) => homeApi(server)

jest.mock('@raven/native', () => ({
  ...jest.requireActual<typeof Native>('@raven/native'),
  apiFor: ({ server }: ApiForProps) => mockApi(server),
  openEventsFor: () => () => ({ addEventListener: () => {}, close: () => {} }),
  cookieJar: { read: async () => ({}), forget: async () => {} },
  secretStore: {
    getItemAsync: async () => null,
    setItemAsync: async () => {},
    deleteItemAsync: async () => {},
  },
}))

const ROWS = SETTING_ROWS.storage

// Two finished episodes of an open library and one behind the PIN, 2 GB each.
const ENTRIES = [
  videoEntryOf({ id: 1, status: DONE_STATUS, group: { ...SEASON_GROUP, library: SERIES_LIBRARY } }),
  videoEntryOf({ id: 2, status: DONE_STATUS, group: { ...SEASON_GROUP, library: SERIES_LIBRARY } }),
  videoEntryOf({ id: 3, status: DONE_STATUS, group: { ...SEASON_GROUP, library: VAULT_LIBRARY } }),
]
const USED = formatBytes(4_000_000_000)

const heldIds = () => Object.values(useDownloads.getState().entries).map(({ mediaId }) => mediaId)

const deleteAll = () => screen.getByRole('button', { name: ROWS.deleteAll })

let client = createScreenClient()

describe("Settings' Downloads", () => {
  beforeEach(() => {
    jest.restoreAllMocks()
    client = createScreenClient()
    useActiveServer.setState({ servers: [NAS], activeId: NAS.id })
    useDownloads.setState({ entries: recordOf(ENTRIES) })
  })

  afterEach(() => untilIdle(client))

  it('tells the room taken without telling of a locked library', async () => {
    await renderScreen({ ui: <DownloadsSection />, client })
    expect(screen.getByText(ROWS.used(USED))).toBeTruthy()
    expect(screen.getByText(ROWS.deleteAllFrees(USED))).toBeTruthy()
  })

  it('deletes every download shown once it has asked, and none when the answer is Keep', async () => {
    const asked: { buttons: AlertButton[] } = { buttons: [] }
    jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => {
      asked.buttons = buttons ?? []
    })
    await renderScreen({ ui: <DownloadsSection />, client })
    await fireEvent.press(deleteAll())
    expect(asked.buttons.map(({ text }) => text)).toEqual([
      DOWNLOAD_COPY.keep,
      DOWNLOAD_COPY.deleteDownload,
    ])
    expect(heldIds()).toEqual([1, 2, 3])
    asked.buttons.at(-1)?.onPress?.()
    await waitFor(() => expect(heldIds()).toEqual([3]))
    expect(await screen.findByText(ROWS.nothing)).toBeTruthy()
  })

  it('has nothing to delete while nothing is downloaded', async () => {
    useDownloads.setState({ entries: {} })
    await renderScreen({ ui: <DownloadsSection />, client })
    expect(screen.getByText(ROWS.nothing)).toBeTruthy()
    expect(deleteAll().props.accessibilityState).toMatchObject({ disabled: true })
  })
})
