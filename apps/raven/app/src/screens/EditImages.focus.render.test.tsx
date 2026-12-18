import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals'
import {
  APP_OWNER_CALLS,
  HTTP_METHODS,
  IMAGE_SOURCES,
  ITEM_IMAGE_KINDS,
  pathFor,
} from '@raven/core'
import type { ApiForProps } from '@raven/native'
import type * as Native from '@raven/native'
import type { AppServer } from '@raven/native/headless'
import type { HeardRequest } from '@raven/native/testing'
import { fireEvent, screen, waitFor } from '@testing-library/react-native'

import { useAccountSession } from '@/account/session'
import { EDIT_IMAGES_COPY } from '@/layouts/imagesKit'
import { APP_ROUTE_PARAMS } from '@/routes'
import { EditImages } from '@/screens/EditImages'
import { useActiveServer } from '@/stores/activeServer'
import { OWNER, SIGNED_IN } from '@/test/adminServer'
import { FILMS, NAS } from '@/test/homeServer'
import { BUSBOYS, BUSBOYS_IMAGES, itemApi } from '@/test/itemServer'
import type * as NavigationFocus from '@/test/navigationFocus'
import { resetTestScreen } from '@/test/navigationFocus'
import { createScreenClient, renderScreen, untilIdle } from '@/test/renderScreen'

// The layouts pick their variant once, as they load, so the TV is set before anything does.
jest.mock('react-native/Libraries/Utilities/Platform', () => {
  const platform = jest.requireActual<{ default: object }>(
    'react-native/Libraries/Utilities/Platform',
  )
  Object.defineProperty(platform.default, 'isTV', { get: () => true })
  return platform
})
const mockServer: { heard: HeardRequest[] } = { heard: [] }
const mockParams = () => ({
  [APP_ROUTE_PARAMS.id]: String(BUSBOYS.id),
  [APP_ROUTE_PARAMS.library]: String(FILMS.id),
})
const mockApi = jest.fn((_server: AppServer) =>
  itemApi({
    hear: (request) => {
      mockServer.heard = [...mockServer.heard, request]
    },
    account: () => OWNER,
  }),
)

jest.mock('expo-router', () => ({
  ...jest.requireActual<typeof NavigationFocus>('@/test/navigationFocus').navigationFocusMocks,
  useRouter: () => ({ push: jest.fn(), back: jest.fn(), canGoBack: () => true }),
  useLocalSearchParams: () => mockParams(),
}))
jest.mock(
  '@/layouts/tvFocus',
  () => jest.requireActual<typeof NavigationFocus>('@/test/navigationFocus').tvFocusMocks,
)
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

// Whatever on screen asks for the remote's focus, by its label.
const preferred = (): unknown[] =>
  screen
    .getAllByRole('button')
    .filter((node) => !!node.props.hasTVPreferredFocus)
    .map((node) => node.props.accessibilityLabel)

describe('Edit images on a TV', () => {
  let client = createScreenClient()

  afterEach(async () => {
    await untilIdle(client)
    useAccountSession.setState({ session: null })
  })

  beforeEach(() => {
    client = createScreenClient()
    resetTestScreen()
    mockServer.heard = []
    useActiveServer.setState({ servers: [NAS], activeId: NAS.id })
    useAccountSession.setState({ session: SIGNED_IN })
  })

  it('lays out a row a kind, opening on the poster in use, with the hint under them', async () => {
    await renderScreen({ ui: <EditImages />, client })
    expect(await screen.findByRole('header', { name: 'Posters' })).toBeTruthy()
    expect(screen.getByRole('header', { name: 'Backdrops' })).toBeTruthy()
    expect(screen.getByRole('header', { name: 'Logos' })).toBeTruthy()
    expect(screen.getByText(EDIT_IMAGES_COPY.admin)).toBeTruthy()
    expect(screen.getByText(EDIT_IMAGES_COPY.noOptions('Logo'))).toBeTruthy()
    expect(screen.getByText(EDIT_IMAGES_COPY.hint)).toBeTruthy()
    expect(preferred()).toEqual(['Poster: TMDB · 2000 by 3000 · English'])
  })

  it('uses an option at once when it is selected', async () => {
    await renderScreen({ ui: <EditImages />, client })
    await fireEvent.press(
      await screen.findByRole('button', { name: 'Poster: TMDB · 1000 by 1500 · No text' }),
    )
    await waitFor(() =>
      expect(mockServer.heard.filter(({ method }) => method !== HTTP_METHODS.get)).toEqual([
        {
          method: HTTP_METHODS.put,
          path: pathFor({
            path: APP_OWNER_CALLS.chooseItemImage.path,
            params: { id: BUSBOYS.id, kind: ITEM_IMAGE_KINDS.poster },
          }),
          body: {
            libraryId: FILMS.id,
            choice: { source: IMAGE_SOURCES.tmdb, ref: BUSBOYS_IMAGES.poster[1]?.ref },
          },
        },
      ]),
    )
  })
})
