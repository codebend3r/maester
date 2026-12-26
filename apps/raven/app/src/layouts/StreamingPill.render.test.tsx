import { beforeEach, describe, expect, it, jest } from '@jest/globals'
import { STREAMING_COPY } from '@raven/core'
import type * as Native from '@raven/native'
import type { ApiForProps } from '@raven/native'
import type { AppServer } from '@raven/native/headless'
import { ravenQueriesFor } from '@raven/ui/headless'
import { act, fireEvent, screen } from '@testing-library/react-native'

import { SETTINGS_ENTRY } from '@/layouts/shelfKit'
import { TouchMenu } from '@/layouts/TouchMenu'
import { TOUCH_NAV_COPY } from '@/layouts/touchMenuKit'
import { TouchNav } from '@/layouts/TouchNav'
import { TouchTabs } from '@/layouts/TouchTabs'
import { TOUCH_TABS_COPY } from '@/layouts/touchTabsKit'
import type { AppQueries } from '@/queries/useAppQueries'
import { APP_ROUTES } from '@/routes'
import { useActiveServer } from '@/stores/activeServer'
import { DEFAULT_APP_PREFS, useAppPrefs } from '@/stores/appPrefs'
import { useReduceMotion } from '@/stores/reduceMotion'
import { useServerReach } from '@/stores/serverReach'
import { useTouchMenu } from '@/stores/touchMenu'
import { signInTestAccount } from '@/test/accountData'
import { NAS, homeApi } from '@/test/homeServer'
import type * as NavigationFocus from '@/test/navigationFocus'
import { leaveTestScreen, resetTestScreen } from '@/test/navigationFocus'
import { createScreenClient, renderScreen, untilSettled } from '@/test/renderScreen'
import { MARAS_PHONE, MARAS_TV, THEOS_IPAD, callsNowOf, streamsServer } from '@/test/streamsServer'

const STREAMS = [MARAS_TV, MARAS_PHONE, THEOS_IPAD]
const PILL = { name: STREAMING_COPY.openStreams(2) } as const
const MORE_WITH_BADGE = { name: `${TOUCH_TABS_COPY.more}, ${STREAMING_COPY.people(2)}` } as const
const STREAMS_WITH_BADGE = {
  name: `${TOUCH_NAV_COPY.streams}, ${STREAMING_COPY.people(2)}`,
} as const

let mockServer = streamsServer({ isOwner: true, streams: [] })
const mockApiOf = (server: AppServer) => ({
  ...homeApi(server),
  ...callsNowOf({ serverNow: () => mockServer }),
})
const mockPush = jest.fn()
const mockWidth = jest.fn<() => number>(() => 390)

jest.mock('expo-router', () => ({
  ...jest.requireActual<typeof NavigationFocus>('@/test/navigationFocus').navigationFocusMocks,
  useRouter: () => ({ push: mockPush, replace: jest.fn(), dismissTo: jest.fn() }),
  usePathname: () => '/',
}))
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: mockWidth(), height: 844, scale: 3, fontScale: 1 }),
}))
jest.mock('@raven/native', () => ({
  ...jest.requireActual<typeof Native>('@raven/native'),
  apiFor: ({ server }: ApiForProps) => mockApiOf(server),
  openEventsFor: () => () => ({ addEventListener: () => {}, close: () => {} }),
}))

const sessionOf = (): AppQueries => {
  const api = { ...homeApi(), ...mockServer.calls }
  return { server: NAS, api, queries: ravenQueriesFor(api), useServerEvents: () => undefined }
}

describe('who is streaming, on a phone or tablet', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    resetTestScreen()
    signInTestAccount()
    mockWidth.mockReturnValue(390)
    useAppPrefs.setState(DEFAULT_APP_PREFS)
    useReduceMotion.setState({ isReduced: true })
    useServerReach.setState({ misses: 0 })
    useActiveServer.setState({ servers: [NAS], activeId: NAS.id })
    mockServer = streamsServer({ isOwner: true, streams: STREAMS })
  })

  it("says the number alone in a phone's header, and opens Streams", async () => {
    await renderScreen({ ui: <TouchNav onBack={jest.fn()} /> })
    const pill = await screen.findByRole('button', PILL)
    expect(screen.getByText('2')).toBeTruthy()
    expect(screen.queryByText(STREAMING_COPY.streaming(2))).toBeNull()
    await fireEvent.press(pill)
    expect(mockPush).toHaveBeenCalledWith(APP_ROUTES.streams)
  })

  it("says it in words in a tablet's header", async () => {
    mockWidth.mockReturnValue(1024)
    await renderScreen({ ui: <TouchNav onBack={jest.fn()} /> })
    await screen.findByRole('button', PILL)
    expect(screen.getByText(STREAMING_COPY.streaming(2))).toBeTruthy()
  })

  it('shows nothing while nobody is streaming', async () => {
    mockServer.streams = []
    const client = createScreenClient()
    await renderScreen({ ui: <TouchNav onBack={jest.fn()} />, client })
    await untilSettled(client)
    expect(mockServer.asked).toBe(1)
    expect(screen.queryByLabelText(/Open Streams/)).toBeNull()
  })

  it('shows a member nothing, and asks nothing for them', async () => {
    mockServer = streamsServer({ isOwner: false, streams: STREAMS })
    const client = createScreenClient()
    const session = sessionOf()
    await renderScreen({
      ui: (
        <>
          <TouchNav onBack={jest.fn()} />
          <TouchTabs session={session} />
        </>
      ),
      client,
    })
    await untilSettled(client)
    expect(screen.queryByLabelText(/Open Streams/)).toBeNull()
    await fireEvent.press(screen.getByRole('tab', { name: TOUCH_TABS_COPY.more }))
    expect(screen.getByRole('link', { name: TOUCH_NAV_COPY.downloads })).toBeTruthy()
    expect(screen.queryByRole('link', { name: TOUCH_NAV_COPY.streams })).toBeNull()
    expect(mockServer.asked).toBe(0)
  })

  it('asks nothing with the server out of reach', async () => {
    useServerReach.setState({ misses: 2 })
    const client = createScreenClient()
    await renderScreen({ ui: <TouchNav onBack={jest.fn()} />, client })
    await untilSettled(client)
    expect(mockServer.asked).toBe(0)
  })

  it('asks nothing while another screen covers it', async () => {
    await leaveTestScreen()
    const client = createScreenClient()
    await renderScreen({ ui: <TouchNav onBack={jest.fn()} />, client })
    await untilSettled(client)
    expect(mockServer.asked).toBe(0)
  })

  it('badges More, and Streams on the sheet it opens, between Downloads and Settings', async () => {
    await renderScreen({ ui: <TouchTabs session={sessionOf()} /> })
    await fireEvent.press(await screen.findByRole('tab', MORE_WITH_BADGE))
    const names = screen.getAllByRole('link').map((tile) => tile.props.accessibilityLabel)
    const at = names.indexOf(STREAMS_WITH_BADGE.name)
    expect(names.slice(at - 1, at + 2)).toEqual([
      TOUCH_NAV_COPY.downloads,
      STREAMS_WITH_BADGE.name,
      SETTINGS_ENTRY.label,
    ])
    await fireEvent.press(screen.getByRole('link', STREAMS_WITH_BADGE))
    expect(mockPush).toHaveBeenCalledWith({ pathname: APP_ROUTES.streams, params: {} })
  })

  it("keeps the owner's Streams without a badge while nobody is streaming", async () => {
    mockServer.streams = []
    const client = createScreenClient()
    await renderScreen({ ui: <TouchTabs session={sessionOf()} />, client })
    await untilSettled(client)
    await fireEvent.press(screen.getByRole('tab', { name: TOUCH_TABS_COPY.more }))
    expect(screen.getByRole('link', { name: TOUCH_NAV_COPY.streams })).toBeTruthy()
  })

  it("badges Streams in a tablet's side menu, after Libraries", async () => {
    await renderScreen({ ui: <TouchMenu session={sessionOf()} /> })
    await act(async () => useTouchMenu.getState().open())
    await screen.findByRole('link', STREAMS_WITH_BADGE)
    const names = screen.getAllByRole('link').map((entry) => entry.props.accessibilityLabel)
    expect(names[names.indexOf(STREAMS_WITH_BADGE.name) - 1]).toBe(TOUCH_NAV_COPY.libraries)
    await act(async () => useTouchMenu.getState().close())
  })
})
