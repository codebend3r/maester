import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals'
import { SCROBBLE_OUTCOMES, SCROBBLE_PARAMS } from '@raven/core'
import type { ApiForProps } from '@raven/native'
import type * as Native from '@raven/native'
import type { AppServer } from '@raven/native/headless'
import { SETTINGS_SECTIONS } from '@raven/ui/headless'

import { settingsHrefOf } from '@/routes'
import { ScrobbleReturn } from '@/screens/ScrobbleReturn'
import { useActiveServer } from '@/stores/activeServer'
import { useScrobbleReturn } from '@/stores/scrobbleReturn'
import { NAS, homeApi } from '@/test/homeServer'
import { createScreenClient, renderScreen, untilIdle } from '@/test/renderScreen'

const mockBack = jest.fn()
const mockReplace = jest.fn()
const mockCanGoBack = jest.fn(() => true)
const mockParams = jest.fn((): Record<string, string> => ({}))
const mockApi = (server: AppServer) => homeApi(server)

jest.mock('expo-router', () => ({
  useIsFocused: () => true,
  useLocalSearchParams: () => mockParams(),
  useRouter: () => ({ back: mockBack, canGoBack: mockCanGoBack, replace: mockReplace }),
}))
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

describe("Last.fm's way back from the browser", () => {
  let client = createScreenClient()

  beforeEach(() => {
    jest.clearAllMocks()
    client = createScreenClient()
    mockCanGoBack.mockReturnValue(true)
    mockParams.mockReturnValue({ [SCROBBLE_PARAMS.outcome]: SCROBBLE_OUTCOMES.linked })
    useScrobbleReturn.setState({ outcome: null })
    useActiveServer.setState({ servers: [NAS], activeId: NAS.id })
  })

  afterEach(() => untilIdle(client))

  it('keeps how it went for Settings, and goes back to it once', async () => {
    await renderScreen({ ui: <ScrobbleReturn />, client })
    expect(useScrobbleReturn.getState().outcome).toBe(SCROBBLE_OUTCOMES.linked)
    expect(mockBack).toHaveBeenCalledTimes(1)
    expect(mockReplace).not.toHaveBeenCalled()
  })

  it('opens Account when the app was started by the address', async () => {
    mockCanGoBack.mockReturnValue(false)
    await renderScreen({ ui: <ScrobbleReturn />, client })
    expect(mockBack).not.toHaveBeenCalled()
    expect(mockReplace).toHaveBeenCalledWith(settingsHrefOf(SETTINGS_SECTIONS.account))
  })

  it('says nothing of an outcome it does not know', async () => {
    mockParams.mockReturnValue({ [SCROBBLE_PARAMS.outcome]: 'stolen' })
    await renderScreen({ ui: <ScrobbleReturn />, client })
    expect(useScrobbleReturn.getState().outcome).toBeNull()
  })
})
