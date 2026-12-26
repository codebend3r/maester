import { beforeEach, describe, expect, it, jest } from '@jest/globals'
import { STREAMING_COPY } from '@raven/core'
import type * as Native from '@raven/native'
import type { ApiForProps } from '@raven/native'
import type { AppServer } from '@raven/native/headless'
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native'

import { HOME_NAV_COPY } from '@/layouts/copy'
import { HomePlate } from '@/layouts/HomePlate.focus'
import { SideMenu } from '@/layouts/SideMenu.focus'
import { APP_ROUTES } from '@/routes'
import { Home } from '@/screens/Home'
import { useActiveServer } from '@/stores/activeServer'
import { useServerReach } from '@/stores/serverReach'
import { signInTestAccount } from '@/test/accountData'
import { NAS, homeApi } from '@/test/homeServer'
import { NATIVE_EVENTS } from '@/test/nativeEvents'
import type * as NavigationFocus from '@/test/navigationFocus'
import {
  askedFor,
  leaveTestScreen,
  resetTestScreen,
  returnToTestScreen,
} from '@/test/navigationFocus'
import { createScreenClient, renderScreen, untilSettled } from '@/test/renderScreen'
import { MARAS_PHONE, MARAS_TV, THEOS_IPAD, callsNowOf, streamsServer } from '@/test/streamsServer'

const STREAMS = [MARAS_TV, MARAS_PHONE, THEOS_IPAD]
const PILL = { name: STREAMING_COPY.openStreams(2) } as const
const ROW_WITH_BADGE = {
  name: `${STREAMING_COPY.title}, ${STREAMING_COPY.people(2)}`,
} as const

let mockServer = streamsServer({ isOwner: true, streams: [] })
const mockApiOf = (server: AppServer) => ({
  ...homeApi(server),
  ...callsNowOf({ serverNow: () => mockServer }),
})
const mockPush = jest.fn()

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
  useRouter: () => ({ push: mockPush, back: jest.fn(), dismissTo: jest.fn() }),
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

const MENU = (
  <SideMenu libraries={[]} onOpenPinned={jest.fn()} onSearch={jest.fn()} onSettings={jest.fn()} />
)

describe('who is streaming, on a TV', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    resetTestScreen()
    signInTestAccount()
    useServerReach.setState({ misses: 0 })
    useActiveServer.setState({ servers: [NAS], activeId: NAS.id })
    mockServer = streamsServer({ isOwner: true, streams: STREAMS })
  })

  it('says it beside the Home plate, opens Streams, and takes the remote back after', async () => {
    await renderScreen({ ui: <HomePlate /> })
    const pill = await screen.findByRole('button', PILL)
    expect(screen.getByText(STREAMING_COPY.streaming(2))).toBeTruthy()
    await fireEvent(pill, NATIVE_EVENTS.focus)
    await fireEvent.press(pill)
    expect(mockPush).toHaveBeenCalledWith(APP_ROUTES.streams)
    await leaveTestScreen()
    await returnToTestScreen()
    expect(askedFor().at(-1)).toBe(PILL.name)
  })

  it('hands the remote to the Home plate as the pill goes from under it', async () => {
    await renderScreen({ ui: <HomePlate /> })
    await fireEvent(await screen.findByRole('button', PILL), NATIVE_EVENTS.focus)
    await act(async () => useServerReach.setState({ misses: 2 }))
    expect(screen.queryByRole('button', PILL)).toBeNull()
    await waitFor(() => expect(askedFor()).toEqual([HOME_NAV_COPY.home]))
  })

  it('leaves the remote where it is when the pill goes while it is elsewhere', async () => {
    await renderScreen({ ui: <HomePlate /> })
    const pill = await screen.findByRole('button', PILL)
    await fireEvent(pill, NATIVE_EVENTS.focus)
    await fireEvent(pill, NATIVE_EVENTS.blur)
    await act(async () => useServerReach.setState({ misses: 2 }))
    expect(screen.queryByRole('button', PILL)).toBeNull()
    expect(askedFor()).toEqual([])
  })

  it('gives Home its opening focus again as the pill goes from under the remote there', async () => {
    await renderScreen({ ui: <Home /> })
    const first = async () => (await screen.findAllByRole('button', { name: 'Busboys' }))[0]
    const pill = await screen.findByRole('button', PILL)
    expect((await first())?.props.hasTVPreferredFocus).toBe(true)
    await fireEvent(pill, NATIVE_EVENTS.focus)
    expect((await first())?.props.hasTVPreferredFocus).not.toBe(true)
    await act(async () => useServerReach.setState({ misses: 2 }))
    expect(screen.queryByRole('button', PILL)).toBeNull()
    expect((await first())?.props.hasTVPreferredFocus).toBe(true)
  })

  it('badges Streams in the side menu, which opens it', async () => {
    await renderScreen({ ui: MENU })
    await fireEvent.press(await screen.findByRole('link', ROW_WITH_BADGE))
    expect(mockPush).toHaveBeenCalledWith(APP_ROUTES.streams)
  })

  it('shows a member no pill and no row, and asks nothing for them', async () => {
    mockServer = streamsServer({ isOwner: false, streams: STREAMS })
    const client = createScreenClient()
    await renderScreen({
      ui: (
        <>
          <HomePlate />
          {MENU}
        </>
      ),
      client,
    })
    await untilSettled(client)
    expect(screen.getByRole('button', { name: HOME_NAV_COPY.home })).toBeTruthy()
    expect(screen.queryByLabelText(/Streams|streaming/)).toBeNull()
    expect(mockServer.asked).toBe(0)
  })
})
