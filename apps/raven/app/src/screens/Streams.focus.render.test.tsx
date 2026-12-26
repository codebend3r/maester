import { beforeEach, describe, expect, it, jest } from '@jest/globals'
import { STREAMING_COPY } from '@raven/core'
import type * as Native from '@raven/native'
import type { ApiForProps } from '@raven/native'
import type { AppServer } from '@raven/native/headless'
import { fireEvent, screen, waitFor } from '@testing-library/react-native'

import { HOME_NAV_COPY } from '@/layouts/copy'
import { Streams } from '@/screens/Streams'
import { useActiveServer } from '@/stores/activeServer'
import { useServerReach } from '@/stores/serverReach'
import { signInTestAccount } from '@/test/accountData'
import { NAS, homeApi } from '@/test/homeServer'
import { NATIVE_EVENTS } from '@/test/nativeEvents'
import type * as NavigationFocus from '@/test/navigationFocus'
import { askedFor, resetTestScreen } from '@/test/navigationFocus'
import { renderScreen } from '@/test/renderScreen'
import {
  MARAS_PHONE,
  MARAS_TV,
  THEOS_IPAD,
  callsNowOf,
  stopNameOf,
  streamsServer,
} from '@/test/streamsServer'

let mockServer = streamsServer({ isOwner: true, streams: [] })
const mockApiOf = (server: AppServer) => ({
  ...homeApi(server),
  ...callsNowOf({ serverNow: () => mockServer }),
})

// The layouts pick their variant once, as they load, so the TV is set before anything does.
jest.mock('react-native/Libraries/Utilities/Platform', () => {
  const platform = jest.requireActual<{ default: object }>(
    'react-native/Libraries/Utilities/Platform',
  )
  Object.defineProperty(platform.default, 'isTV', { get: () => true })
  return platform
})
jest.mock('expo-router', () => ({
  ...jest.requireActual<typeof NavigationFocus>('@/test/navigationFocus').navigationFocusMocks,
  useRouter: () => ({ back: jest.fn(), canGoBack: () => true, dismissTo: jest.fn() }),
}))
jest.mock(
  '@/layouts/tvFocus',
  () => jest.requireActual<typeof NavigationFocus>('@/test/navigationFocus').tvFocusMocks,
)
jest.mock('@raven/native', () => ({
  ...jest.requireActual<typeof Native>('@raven/native'),
  apiFor: ({ server }: ApiForProps) => mockApiOf(server),
  openEventsFor: () => () => ({ addEventListener: () => {}, close: () => {} }),
  cookieJar: { read: async () => ({}), forget: async () => {} },
  secretStore: {
    getItemAsync: async () => null,
    setItemAsync: async () => {},
    deleteItemAsync: async () => {},
  },
}))

const stopOf = async (stream: typeof MARAS_TV) =>
  screen.findByRole('button', { name: stopNameOf(stream) })

// Presses Stop as the remote does, once it is on it.
const stopWithRemote = async (stream: typeof MARAS_TV) => {
  await fireEvent(await stopOf(stream), NATIVE_EVENTS.focus)
  await fireEvent.press(await stopOf(stream))
}

describe('Streams on a TV', () => {
  beforeEach(() => {
    resetTestScreen()
    signInTestAccount()
    useActiveServer.setState({ servers: [NAS], activeId: NAS.id })
    useServerReach.setState({ misses: 0 })
    mockServer = streamsServer({ isOwner: true, streams: [MARAS_TV, MARAS_PHONE, THEOS_IPAD] })
  })

  it("opens on the first stream's Stop", async () => {
    await renderScreen({ ui: <Streams /> })
    expect((await stopOf(MARAS_TV)).props.hasTVPreferredFocus).toBe(true)
    expect((await stopOf(THEOS_IPAD)).props.hasTVPreferredFocus).not.toBe(true)
    expect(askedFor()).toEqual([stopNameOf(MARAS_TV)])
  })

  it('sends the remote to the stream that takes the place of the one it stopped', async () => {
    await renderScreen({ ui: <Streams /> })
    await stopWithRemote(MARAS_TV)
    await waitFor(() => expect(askedFor().at(-1)).toBe(stopNameOf(MARAS_PHONE)))
    expect(mockServer.stopped).toEqual([MARAS_TV.id])
  })

  it('sends the remote Home once the last stream is stopped, and never back for a later one', async () => {
    mockServer.streams = [THEOS_IPAD]
    await renderScreen({ ui: <Streams /> })
    await stopWithRemote(THEOS_IPAD)
    expect(await screen.findByText(STREAMING_COPY.nobodyStreaming)).toBeTruthy()
    expect(askedFor().at(-1)).toBe(HOME_NAV_COPY.home)
    mockServer.streams = [MARAS_TV]
    const later = await screen.findByRole(
      'button',
      { name: stopNameOf(MARAS_TV) },
      { timeout: 4000 },
    )
    expect(later.props.hasTVPreferredFocus).not.toBe(true)
    expect(askedFor().at(-1)).toBe(HOME_NAV_COPY.home)
  })

  it('opens on the Home plate while nobody streams', async () => {
    mockServer.streams = []
    await renderScreen({ ui: <Streams /> })
    await screen.findByText(STREAMING_COPY.nobodyStreaming)
    expect(askedFor()).toEqual([HOME_NAV_COPY.home])
  })
})
