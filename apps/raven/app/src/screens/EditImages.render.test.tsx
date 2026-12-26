import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals'
import {
  type Account,
  APP_CLIENT_CALLS,
  APP_OWNER_CALLS,
  HTTP_METHODS,
  IMAGE_SOURCES,
  ITEM_IMAGE_KINDS,
  pathFor,
} from '@raven/core'
import type { ApiForProps } from '@raven/native'
import type * as Native from '@raven/native'
import type { AppServer } from '@raven/native/headless'
import { type HeardRequest, pathWithId } from '@raven/native/testing'
import { fireEvent, screen, waitFor } from '@testing-library/react-native'

import { useAccountSession } from '@/account/session'
import { EDIT_IMAGES_COPY } from '@/layouts/imagesKit'
import { APP_ROUTE_PARAMS, ROUTE_TARGETS, hrefOf } from '@/routes'
import { EditImages } from '@/screens/EditImages'
import { Item } from '@/screens/Item'
import { useActiveServer } from '@/stores/activeServer'
import { OWNER, SIGNED_IN } from '@/test/adminServer'
import { FILMS, NAS } from '@/test/homeServer'
import { BUSBOYS, BUSBOYS_FILE, BUSBOYS_IMAGES, SEVERANCE, itemApi } from '@/test/itemServer'
import { createScreenClient, renderScreen, untilIdle } from '@/test/renderScreen'

const MEMBER: Account = { ...OWNER, isOwner: false }

const mockPush = jest.fn()
const mockBack = jest.fn()
const mockParams = jest.fn((): Record<string, string> => ({}))
// The window's width: an iPad's unless a test holds a phone.
const mockWidth = jest.fn(() => 1024)
// Who the server says is signed in, and what it heard, per test.
const mockServer: { account: Account; heard: HeardRequest[] } = { account: OWNER, heard: [] }
const mockApi = jest.fn((_server: AppServer) =>
  itemApi({
    hear: (request) => {
      mockServer.heard = [...mockServer.heard, request]
    },
    account: () => mockServer.account,
  }),
)

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, back: mockBack, canGoBack: () => true }),
  useIsFocused: () => true,
  useLocalSearchParams: () => mockParams(),
}))
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: mockWidth(), height: 844, scale: 3, fontScale: 1 }),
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

const shown = { client: createScreenClient() }

type RenderProps = { ui: React.JSX.Element; params: Record<string, string> }

const renderWith = async ({ ui, params }: RenderProps) => {
  mockParams.mockReturnValue(params)
  shown.client = createScreenClient()
  return renderScreen({ ui, client: shown.client })
}

// Waits until the page has asked who is signed in, so a missing Edit images means something.
const untilAsked = () =>
  waitFor(() =>
    expect(mockServer.heard.map(({ path }) => path)).toContain(APP_CLIENT_CALLS.getMe.path),
  )

describe('Edit images on a phone or tablet', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockWidth.mockReturnValue(1024)
    mockServer.account = OWNER
    mockServer.heard = []
    useActiveServer.setState({ servers: [NAS], activeId: NAS.id })
    useAccountSession.setState({ session: SIGNED_IN })
  })

  afterEach(async () => {
    await untilIdle(shown.client)
    useAccountSession.setState({ session: null })
  })

  it("offers the owner Edit images on a movie's page, opening it on the page's library", async () => {
    await renderWith({ ui: <Item />, params: { [APP_ROUTE_PARAMS.id]: String(BUSBOYS.id) } })
    await fireEvent.press(await screen.findByRole('button', { name: EDIT_IMAGES_COPY.title }))
    expect(mockPush).toHaveBeenCalledWith(
      hrefOf({
        kind: ROUTE_TARGETS.images,
        itemId: BUSBOYS.id,
        libraryId: BUSBOYS_FILE.libraryId,
        fileId: null,
      }),
    )
  })

  it("offers the owner Edit images on a show's page", async () => {
    await renderWith({ ui: <Item />, params: { [APP_ROUTE_PARAMS.id]: String(SEVERANCE.id) } })
    expect(await screen.findByRole('button', { name: EDIT_IMAGES_COPY.title })).toBeTruthy()
  })

  it('offers a member no Edit images', async () => {
    mockServer.account = MEMBER
    await renderWith({ ui: <Item />, params: { [APP_ROUTE_PARAMS.id]: String(BUSBOYS.id) } })
    await screen.findByRole('header', { name: 'Busboys' })
    await untilAsked()
    expect(screen.queryByRole('button', { name: EDIT_IMAGES_COPY.title })).toBeNull()
  })

  it('lists the options with the one in use marked, and a tap uses another at once', async () => {
    await renderWith({
      ui: <EditImages />,
      params: {
        [APP_ROUTE_PARAMS.id]: String(BUSBOYS.id),
        [APP_ROUTE_PARAMS.library]: String(FILMS.id),
      },
    })
    expect(await screen.findByText('Busboys · 2026')).toBeTruthy()
    const current = await screen.findByRole('button', {
      name: 'Poster: TMDB · 2000 by 3000 · English',
    })
    expect(current.props.accessibilityState).toMatchObject({ selected: true, disabled: true })
    expect(screen.getByText(EDIT_IMAGES_COPY.toChooseWide(2))).toBeTruthy()
    await fireEvent.press(
      screen.getByRole('button', { name: 'Poster: TMDB · 1000 by 1500 · No text' }),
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

  it("asks for the library's options and switches to the backdrops", async () => {
    await renderWith({
      ui: <EditImages />,
      params: { [APP_ROUTE_PARAMS.id]: String(BUSBOYS.id) },
    })
    // A phone's tabs are chips and an iPad's a rail, so the tab is found by its name alone.
    await fireEvent.press(
      await screen.findByLabelText(EDIT_IMAGES_COPY.tab({ name: 'Backdrop', count: 1 })),
    )
    expect(
      await screen.findByRole('button', { name: 'Backdrop: TMDB · 3840 by 2160 · No text' }),
    ).toBeTruthy()
    expect(mockServer.heard.map(({ path }) => path)).toContain(
      pathWithId({ path: APP_OWNER_CALLS.getItemImages.path, id: BUSBOYS.id }),
    )
  })

  it('shows a phone the one in use large, then every option under the tap line', async () => {
    mockWidth.mockReturnValue(390)
    await renderWith({
      ui: <EditImages />,
      params: { [APP_ROUTE_PARAMS.id]: String(BUSBOYS.id) },
    })
    expect(await screen.findByText(EDIT_IMAGES_COPY.inUse)).toBeTruthy()
    expect(screen.getByText(EDIT_IMAGES_COPY.toChoose(2))).toBeTruthy()
    expect(screen.queryByText(EDIT_IMAGES_COPY.ownPictures)).toBeNull()
    await fireEvent.press(
      screen.getByLabelText(EDIT_IMAGES_COPY.tab({ name: 'Backdrop', count: 1 })),
    )
    expect(
      await screen.findByRole('button', { name: 'Backdrop: TMDB · 3840 by 2160 · No text' }),
    ).toBeTruthy()
  })

  it('goes back with Done', async () => {
    await renderWith({
      ui: <EditImages />,
      params: { [APP_ROUTE_PARAMS.id]: String(BUSBOYS.id) },
    })
    await fireEvent.press(await screen.findByRole('button', { name: EDIT_IMAGES_COPY.done }))
    expect(mockBack).toHaveBeenCalled()
  })
})
