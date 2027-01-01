import { afterEach, beforeEach, jest } from '@jest/globals'
import type { ApiForProps } from '@raven/native'
import type * as Native from '@raven/native'
import type { AppServer } from '@raven/native/headless'
import { type HeardRequest, STATUSES } from '@raven/native/testing'
import type * as VideoMock from '@raven/native/testing/video'
import { drawnVideo, resetDrawnVideo, startVideo } from '@raven/native/testing/video'
import { CONTROLS_LINGER_SECONDS, usePlayerPrefs } from '@raven/ui/headless'
import { cleanup, screen, waitFor } from '@testing-library/react-native'
import { type ScaledSize, StyleSheet } from 'react-native'
import type { ReactVideoProps } from 'react-native-video'

import { PLAYER_COPY } from '@/layouts/playerKit'
import { APP_ROUTES, APP_ROUTE_PARAMS } from '@/routes'
import { Player } from '@/screens/Player'
import { useActiveServer } from '@/stores/activeServer'
import { DEFAULT_APP_PREFS, useAppPrefs } from '@/stores/appPrefs'
import { NAS } from '@/test/homeServer'
import { BUSBOYS_MP4, playerApi } from '@/test/playerServer'
import { createScreenClient, renderScreen, untilIdle } from '@/test/renderScreen'

/**
 * The player on a phone or tablet, over a server and a video that stand in for the real ones.
 * Its mocks are set as it loads, so a test imports it before anything that reads what they
 * stand in for.
 */

export const mockPush = jest.fn()
export const mockReplace = jest.fn()
export const mockSetOptions = jest.fn()
const mockPathname = jest.fn((): string => APP_ROUTES.play)
export const mockBack = jest.fn()
const mockParams = jest.fn((): Record<string, string> => ({
  [APP_ROUTE_PARAMS.mediaId]: String(BUSBOYS_MP4.id),
}))
// What the server heard, and how it answers the ticket, per test.
export const mockServer: { heard: HeardRequest[]; ticketStatus: number } = {
  heard: [],
  ticketStatus: STATUSES.ok,
}

// An iPhone's window, upright or sideways, as each test holds it.
export const PORTRAIT_WINDOW = { width: 390, height: 844, scale: 3, fontScale: 1 } as const
export const LANDSCAPE_WINDOW = { width: 844, height: 390, scale: 3, fontScale: 1 } as const
// A window on its side too narrow for the transport and the tools on one row, as an iPhone SE's is for all five tools.
export const NARROW_WINDOW = { width: 480, height: 375, scale: 2, fontScale: 1 } as const
export const mockWindow = jest.fn<() => ScaledSize>(() => PORTRAIT_WINDOW)

jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockWindow(),
}))
jest.mock('expo-router', () => ({
  useIsFocused: () => true,
  useNavigation: () => ({ setOptions: mockSetOptions }),
  useRouter: () => ({
    push: mockPush,
    replace: mockReplace,
    back: mockBack,
    canGoBack: () => true,
  }),
  useLocalSearchParams: () => mockParams(),
  usePathname: () => mockPathname(),
}))
const mockApi = jest.fn((_server: AppServer) =>
  playerApi({
    hear: (request) => {
      mockServer.heard = [...mockServer.heard, request]
    },
    ticketStatus: mockServer.ticketStatus,
  }),
)

jest.mock('@raven/native', () => ({
  ...jest.requireActual<typeof Native>('@raven/native'),
  apiFor: ({ server }: ApiForProps) => mockApi(server),
  openEventsFor: () => () => ({ addEventListener: () => {}, close: () => {} }),
  watchNetwork: () => () => {},
  cookieJar: { read: async () => ({}), forget: async () => {} },
  secretStore: {
    getItemAsync: async () => null,
    setItemAsync: async () => {},
    deleteItemAsync: async () => {},
  },
}))
jest.mock('react-native-video', () =>
  jest.requireActual<typeof VideoMock>('@raven/native/testing/video').videoModuleMock(),
)

// The wash and the play state's mark are hidden from assistive technology, which the queries leave out unless asked.
export const HIDDEN = { includeHiddenElements: true } as const

export const shown = { client: createScreenClient() }

let servers = 0

export const renderPlayer = async (params: Record<string, string>) => {
  mockParams.mockReturnValue(params)
  shown.client = createScreenClient()
  return renderScreen({ ui: <Player />, client: shown.client })
}

// The picture under the controls, which takes the taps and the holds.
export const surface = () =>
  screen.getByRole('button', {
    name: new RegExp(
      `^(${PLAYER_COPY.showControls}|${PLAYER_COPY.pausePicture}|${PLAYER_COPY.playPicture})$`,
    ),
  })

// A touch near each edge of the upright window.
const TOUCH_INSET = 20
export const RIGHT = { nativeEvent: { pageX: PORTRAIT_WINDOW.width - TOUCH_INSET } }
export const LEFT = { nativeEvent: { pageX: TOUCH_INSET } }

// The props the player was last drawn with.
export const videoProps = (): ReactVideoProps => {
  const { props } = drawnVideo
  if (props === null) throw new Error('The player was never drawn')
  return props
}

// The player's props once it has a source to play.
export const loadedVideo = async (): Promise<ReactVideoProps> => {
  await screen.findByRole('button', { name: PLAYER_COPY.pause })
  // The controls can show before the video is drawn, which a busy machine makes long enough to see.
  return waitFor(videoProps)
}

// What a drawn element is painted with.
export const styleOf = (node: ReturnType<typeof screen.getByRole>) =>
  StyleSheet.flatten(node.props.style)

// Fires what the player says as it opens Busboys and starts.
export const start = async (props: ReactVideoProps) =>
  startVideo({ props, duration: BUSBOYS_MP4.duration ?? 0 })

// Readies each test's window, server and prefs, and empties the cache after it.
export const setUpTouchPlayer = () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockWindow.mockImplementation(() => PORTRAIT_WINDOW)
    mockServer.heard = []
    mockServer.ticketStatus = STATUSES.ok
    resetDrawnVideo()
    useAppPrefs.setState(DEFAULT_APP_PREFS)
    usePlayerPrefs.setState({
      subtitles: { on: false, language: null },
      controlsLingerSeconds: CONTROLS_LINGER_SECONDS.initial,
    })
    // A server of its own for each test, so no test plays on a ticket or a probe another held.
    const server = { ...NAS, id: `0f8fad5b-d9cb-469f-a165-${String(++servers).padStart(12, '0')}` }
    useActiveServer.setState({ servers: [server], activeId: server.id })
  })

  /**
   * The subtitle windows keep their own half hour in the cache, which would hold jest open: the
   * screen goes first, so no query is let go of after the cache is emptied.
   */
  afterEach(async () => {
    await untilIdle(shown.client)
    await cleanup()
    shown.client.clear()
    jest.restoreAllMocks()
  })
}
