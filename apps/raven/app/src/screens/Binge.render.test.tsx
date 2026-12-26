import { beforeEach, describe, expect, it, jest } from '@jest/globals'
import type { ApiForProps } from '@raven/native'
import type * as Native from '@raven/native'
import type { AppServer } from '@raven/native/headless'
import { fireEvent, screen } from '@testing-library/react-native'

import { APP_ROUTES } from '@/routes'
import { Binge } from '@/screens/Binge'
import { BINGE_PAGE_COPY } from '@/screens/copy'
import { useActiveServer } from '@/stores/activeServer'
import { NAS, SEVERANCE_PAGE, homeApi } from '@/test/homeServer'
import { renderScreen } from '@/test/renderScreen'

// The shows the server says are binged.
const mockBinge: { ids: number[]; historyIds: number[] } = { ids: [], historyIds: [] }
const mockPush = jest.fn()
const mockBack = jest.fn()
const mockApi = jest.fn((server: AppServer) => {
  const api = homeApi(server)
  return { ...api, getBinge: async () => ({ ...mockBinge, hasSeenTip: true }) }
})

jest.mock('expo-router', () => ({
  useIsFocused: () => true,
  useRouter: () => ({ push: mockPush, back: mockBack, canGoBack: () => true }),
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

describe('Binge on a phone or tablet', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockBinge.ids = []
    mockBinge.historyIds = []
    useActiveServer.setState({ servers: [NAS], activeId: NAS.id })
  })

  it('says no show is set to binge while the list is empty', async () => {
    await renderScreen({ ui: <Binge /> })
    expect(await screen.findByText(BINGE_PAGE_COPY.none)).toBeTruthy()
    expect(screen.getByRole('header', { name: BINGE_PAGE_COPY.title })).toBeTruthy()
  })

  it("lists each binged show as a row, as the web's Binge page does", async () => {
    mockBinge.ids = [SEVERANCE_PAGE.id]
    await renderScreen({ ui: <Binge /> })
    expect(await screen.findByText(SEVERANCE_PAGE.title)).toBeTruthy()
    expect(screen.queryByText(BINGE_PAGE_COPY.none)).toBeNull()
    expect(screen.getByText('0 of 9 episodes · 0%')).toBeTruthy()
    expect(screen.getByLabelText('0 of 9 episodes watched')).toBeTruthy()
  })

  it('lists a show binged to its end under the history, apart from the ones being binged', async () => {
    mockBinge.historyIds = [SEVERANCE_PAGE.id]
    await renderScreen({ ui: <Binge /> })
    expect(await screen.findByText(SEVERANCE_PAGE.title)).toBeTruthy()
    expect(screen.getByRole('header', { name: BINGE_PAGE_COPY.history })).toBeTruthy()
    expect(screen.queryByRole('header', { name: BINGE_PAGE_COPY.current })).toBeNull()
    expect(screen.getByText(BINGE_PAGE_COPY.none)).toBeTruthy()
  })

  it("opens the show's page from a row's title", async () => {
    mockBinge.ids = [SEVERANCE_PAGE.id]
    await renderScreen({ ui: <Binge /> })
    await fireEvent.press(await screen.findByRole('link', { name: SEVERANCE_PAGE.title }))
    expect(mockPush).toHaveBeenCalledWith(
      expect.objectContaining({
        pathname: APP_ROUTES.item,
        params: expect.objectContaining({ id: String(SEVERANCE_PAGE.id) }),
      }),
    )
  })
})
