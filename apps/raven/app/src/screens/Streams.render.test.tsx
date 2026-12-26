import { beforeEach, describe, expect, it, jest } from '@jest/globals'
import { STREAMING_COPY } from '@raven/core'
import type * as Native from '@raven/native'
import type { ApiForProps } from '@raven/native'
import type { AppServer } from '@raven/native/headless'
import { fireEvent, screen, waitFor } from '@testing-library/react-native'

import { STREAMS_COPY } from '@/screens/copy'
import { Streams } from '@/screens/Streams'
import { useActiveServer } from '@/stores/activeServer'
import { useServerReach } from '@/stores/serverReach'
import { signInTestAccount } from '@/test/accountData'
import { NAS, homeApi } from '@/test/homeServer'
import { NATIVE_EVENTS } from '@/test/nativeEvents'
import { createScreenClient, renderScreen, untilSettled } from '@/test/renderScreen'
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

jest.mock('expo-router', () => ({
  useIsFocused: () => true,
  useRouter: () => ({ push: jest.fn(), back: jest.fn(), canGoBack: () => true }),
}))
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

const STREAMS = [MARAS_TV, MARAS_PHONE, THEOS_IPAD]

// The cards wait for the width they share, which jest never lays out.
const layOut = async () => {
  await screen.findByRole('header', { name: STREAMING_COPY.title })
  const [cards] = screen.container.queryAll((node) => typeof node.props.onLayout === 'function')
  if (cards === undefined) throw new Error('Nothing on the page asks for its width.')
  await fireEvent(cards, NATIVE_EVENTS.layout, {
    nativeEvent: { layout: { x: 0, y: 0, width: 358, height: 0 } },
  })
}

describe('Streams on a phone or tablet', () => {
  beforeEach(() => {
    signInTestAccount()
    useActiveServer.setState({ servers: [NAS], activeId: NAS.id })
    useServerReach.setState({ misses: 0 })
    mockServer = streamsServer({ isOwner: true, streams: STREAMS })
  })

  it('counts the people, not their screens, and shows who watches what and how', async () => {
    await renderScreen({ ui: <Streams /> })
    await layOut()
    expect(screen.getByText(STREAMING_COPY.people(2))).toBeTruthy()
    expect(screen.getByText('mara@example.com on Apple TV')).toBeTruthy()
    expect(screen.getByText('mara@example.com on iPhone')).toBeTruthy()
    expect(screen.getByText('theo@example.com on iPad')).toBeTruthy()
    expect(screen.getAllByText('Direct play')).toHaveLength(STREAMS.length)
  })

  it('draws no pill of its own, since its heading says as much', async () => {
    await renderScreen({ ui: <Streams /> })
    await layOut()
    expect(screen.queryByRole('button', { name: STREAMING_COPY.openStreams(2) })).toBeNull()
  })

  it('stops a stream, whose card goes', async () => {
    await renderScreen({ ui: <Streams /> })
    await layOut()
    await fireEvent.press(screen.getByRole('button', { name: stopNameOf(THEOS_IPAD) }))
    await waitFor(() => expect(screen.queryByText('theo@example.com on iPad')).toBeNull())
    expect(mockServer.stopped).toEqual([THEOS_IPAD.id])
    expect(screen.getByText(STREAMING_COPY.people(1))).toBeTruthy()
  })

  it('says on the card why the server would not stop it', async () => {
    mockServer.refusal = 'It is already over.'
    await renderScreen({ ui: <Streams /> })
    await layOut()
    await fireEvent.press(screen.getByRole('button', { name: stopNameOf(THEOS_IPAD) }))
    expect(await screen.findByText(STREAMING_COPY.couldNotStop('It is already over.'))).toBeTruthy()
  })

  it('says so when nobody is streaming', async () => {
    mockServer.streams = []
    await renderScreen({ ui: <Streams /> })
    expect(await screen.findByText(STREAMING_COPY.nobodyStreaming)).toBeTruthy()
  })

  it('shows none and asks nothing while the server is out of reach', async () => {
    useServerReach.setState({ misses: 2 })
    await renderScreen({ ui: <Streams /> })
    expect(await screen.findByText(STREAMS_COPY.outOfReach)).toBeTruthy()
    expect(mockServer.asked).toBe(0)
  })

  it("tells a member it is the owner's, and asks nothing for them", async () => {
    mockServer = streamsServer({ isOwner: false, streams: STREAMS })
    const client = createScreenClient()
    await renderScreen({ ui: <Streams />, client })
    expect(await screen.findByText(STREAMS_COPY.ownersOnly)).toBeTruthy()
    await untilSettled(client)
    expect(mockServer.asked).toBe(0)
  })
})
