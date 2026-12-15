import { beforeEach, describe, expect, it, jest } from '@jest/globals'
import { DEVICE_LINK_PARAM, DEVICE_LINK_PATH } from '@raven/core'
import type * as NativeTest from '@/test/nativeWithFakeDisk'
import { LINK_COPY, SETTINGS_COPY } from '@raven/wren'
import { accountServers, useWrenAccount } from '@raven/wren-native'
import { WREN_ROUTES } from '@raven/wren-native/headless'
import { LISTENER, musicApi } from '@raven/wren-native/testing'
import { fireEvent, renderRouter, screen } from 'expo-router/testing-library'
import type { ComponentProps, createElement as CreateElement } from 'react'
import type { View as NativeView } from 'react-native'

import { queryClient } from '@/queryClient'
import { LINK_ROUTE } from '@/screens/link/linkRoutes'
import { WREN_TREE } from '@/test/wrenTree'

const mockApi = musicApi()
const TV = 'Wren on your TV'
const CODE = 'BCDFGHJK'
const SHOWN = 'BCDF-GHJK'

jest.mock('expo-splash-screen', () => ({
  preventAutoHideAsync: async () => true,
  hideAsync: async () => {},
}))
jest.mock('@raven/native', () => ({
  ...jest.requireActual<typeof NativeTest>('@/test/nativeWithFakeDisk').nativeWithFakeDisk(),
  apiFor: () => mockApi,
  cookieJar: { read: async () => ({}), forget: async () => {} },
  secretStore: {
    getItemAsync: async () => null,
    setItemAsync: async () => {},
    deleteItemAsync: async () => {},
  },
}))

// What the system says of the camera, which a test sets before it opens it.
let mockCamera = { granted: true, canAskAgain: true }

type CameraViewProps = ComponentProps<typeof NativeView> & {
  onBarcodeScanned: (scanned: { data: string }) => void
}

jest.mock('expo-camera', () => {
  const { createElement } = jest.requireActual<{ createElement: typeof CreateElement }>('react')
  const { View } = jest.requireActual<{ View: typeof NativeView }>('react-native')
  return {
    CameraView: (props: CameraViewProps) => createElement(View, props),
    useCameraPermissions: () => [mockCamera, async () => mockCamera],
  }
})

const request = jest.spyOn(accountServers, 'deviceSignInRequest')
const approve = jest.spyOn(accountServers, 'approveDeviceSignIn')

const openLink = () => renderRouter(WREN_TREE, { initialUrl: LINK_ROUTE.path })

// Types a code into the field and sends it with Continue.
const typeCode = async (typed: string) => {
  await fireEvent.changeText(await screen.findByLabelText(LINK_COPY.code), typed)
  await fireEvent.press(screen.getByRole('button', { name: LINK_COPY.continue }))
}

describe('Sign in a TV', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    queryClient.clear()
    mockCamera = { granted: true, canAskAgain: true }
    useWrenAccount.setState({ session: LISTENER })
    mockApi.listLibraries.mockResolvedValue([])
    request.mockImplementation(async ({ code }) => (code === CODE ? TV : null))
    approve.mockImplementation(async ({ code }) => code === CODE)
  })

  it("opens from Settings' account, under the card", async () => {
    const router = await renderRouter(WREN_TREE, { initialUrl: WREN_ROUTES.settings })
    await fireEvent.press(await screen.findByRole('button', { name: SETTINGS_COPY.signInTv }))
    expect(await screen.findByText(LINK_COPY.enterNote)).toBeTruthy()
    expect(router.getPathname()).toBe(LINK_ROUTE.path)
  })

  it('takes a typed code in any case and names the TV, the account and the code', async () => {
    await openLink()
    await typeCode('bcdf ghjk')
    expect(
      await screen.findByText(LINK_COPY.asks({ device: TV, email: LISTENER.email })),
    ).toBeTruthy()
    expect(screen.getByText(LINK_COPY.onlyIf)).toBeTruthy()
    expect(screen.getByText(SHOWN)).toBeTruthy()
    expect(request).toHaveBeenCalledWith({ code: CODE })
    expect(approve).not.toHaveBeenCalled()
  })

  it('approves on one press and says the TV is signing in', async () => {
    await openLink()
    await typeCode(SHOWN)
    await fireEvent.press(await screen.findByRole('button', { name: LINK_COPY.approve }))
    expect(await screen.findByText(LINK_COPY.approvedTitle)).toBeTruthy()
    expect(approve).toHaveBeenCalledWith({ code: CODE })
    expect(screen.getByRole('button', { name: LINK_COPY.done })).toBeTruthy()
  })

  it('says a code no TV waits on is not waiting, and asks for another', async () => {
    await openLink()
    await typeCode('ZZZZ-ZZZZ')
    expect(await screen.findByText(LINK_COPY.unknownTitle)).toBeTruthy()
    expect(screen.getByLabelText(LINK_COPY.code)).toBeTruthy()
  })

  it('offers to try again when the account does not answer, and then asks again', async () => {
    request.mockRejectedValueOnce(new TypeError('Network request failed'))
    await openLink()
    await typeCode(SHOWN)
    await fireEvent.press(await screen.findByRole('button', { name: LINK_COPY.tryAgain }))
    expect(await screen.findByText(LINK_COPY.confirmTitle)).toBeTruthy()
  })

  it("reads the code off the TV's QR code, past one that holds none", async () => {
    await openLink()
    await fireEvent.press(await screen.findByRole('button', { name: LINK_COPY.scan }))
    const camera = await screen.findByLabelText(LINK_COPY.camera)
    expect(screen.getByText(LINK_COPY.scanNote)).toBeTruthy()

    await fireEvent(camera, 'barcodeScanned', { data: 'https://example.com/menu' })
    expect(screen.getByLabelText(LINK_COPY.camera)).toBeTruthy()
    await fireEvent(camera, 'barcodeScanned', {
      data: `https://raven.example${DEVICE_LINK_PATH}?${DEVICE_LINK_PARAM}=${SHOWN}`,
    })
    expect(await screen.findByText(LINK_COPY.confirmTitle)).toBeTruthy()
  })

  it('falls back to typing the code when the camera is refused', async () => {
    mockCamera = { granted: false, canAskAgain: false }
    await openLink()
    await fireEvent.press(await screen.findByRole('button', { name: LINK_COPY.scan }))
    expect(await screen.findByText(LINK_COPY.noCamera)).toBeTruthy()
    expect(screen.queryByLabelText(LINK_COPY.camera)).toBeNull()

    await fireEvent.press(screen.getByRole('button', { name: LINK_COPY.typeInstead }))
    await typeCode(SHOWN)
    expect(await screen.findByText(LINK_COPY.confirmTitle)).toBeTruthy()
  })
})
