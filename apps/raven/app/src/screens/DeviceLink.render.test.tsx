import { beforeEach, describe, expect, it, jest } from '@jest/globals'
import {
  DEVICE_LINK_PARAM,
  DEVICE_LINK_PATH,
  DEVICE_SIGN_IN_RPCS,
  type FetchLike,
} from '@raven/core'
import type * as Native from '@raven/native'
import { fireEvent, screen } from '@testing-library/react-native'
import type { ComponentProps, createElement as CreateElement } from 'react'
import type { View as NativeView } from 'react-native'

import type * as Scanner from '@/layouts/CameraScanner'
import { DeviceLink } from '@/screens/DeviceLink'
import { LINK_COPY } from '@/screens/copy'
import {
  type AccountData,
  accountDataOf,
  accountFetchOf,
  signInTestAccount,
} from '@/test/accountData'
import { renderScreen } from '@/test/renderScreen'

const TV = 'Living room TV'
const CODE = 'BCDFGHJK'
const SHOWN = 'BCDF-GHJK'
const EMAIL = 'viewer@example.com'

let mockAccount: AccountData = accountDataOf()
// Whether the account's database fails the next look at a code, as when it is out of reach.
let mockIsDown = false
const mockAccountFetch: FetchLike = async (url, init) => {
  if (mockIsDown && url.endsWith(DEVICE_SIGN_IN_RPCS.request)) {
    mockIsDown = false
    throw new TypeError('Network request failed')
  }
  return accountFetchOf(mockAccount)(url, init)
}

jest.mock('@raven/native', () => ({
  ...jest.requireActual<typeof Native>('@raven/native'),
  openFetch: ((url, init) => mockAccountFetch(url, init)) satisfies FetchLike,
  cookieJar: { read: async () => ({}), forget: async () => {} },
  secretStore: {
    getItemAsync: async () => null,
    setItemAsync: async () => {},
    deleteItemAsync: async () => {},
  },
}))

const mockBack = jest.fn()
jest.mock('expo-router', () => ({ useRouter: () => ({ back: mockBack, canGoBack: () => true }) }))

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

// jest runs no dynamic import, so the camera the phone loads once it is opened is here at once.
jest.mock('@/layouts/CodeCamera.touch', () => ({
  touchCodeCamera: {
    CodeCamera: jest.requireActual<typeof Scanner>('@/layouts/CameraScanner').CameraScanner,
  },
}))

// Types a code into the field and sends it with Continue.
const typeCode = async (typed: string) => {
  await fireEvent.changeText(await screen.findByLabelText(LINK_COPY.code), typed)
  await fireEvent.press(screen.getByRole('button', { name: LINK_COPY.continue }))
}

describe('Sign in a TV on a phone or tablet', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockAccount = accountDataOf({ waitingTvs: { [CODE]: TV } })
    mockIsDown = false
    mockCamera = { granted: true, canAskAgain: true }
    signInTestAccount()
  })

  it('asks for the code first, offering the camera, and takes it typed in any case', async () => {
    await renderScreen({ ui: <DeviceLink /> })
    expect(await screen.findByText(LINK_COPY.enterLead)).toBeTruthy()
    expect(screen.getByRole('button', { name: LINK_COPY.scan })).toBeTruthy()
    await fireEvent.changeText(screen.getByLabelText(LINK_COPY.code), 'bcd')
    expect(
      screen.getByRole('button', { name: LINK_COPY.continue }).props.accessibilityState,
    ).toMatchObject({ disabled: true })

    await typeCode('bcdf ghjk')
    expect(await screen.findByText(LINK_COPY.confirmTitle)).toBeTruthy()
  })

  it('names the TV, the account and the code before anything is approved', async () => {
    await renderScreen({ ui: <DeviceLink /> })
    await typeCode(SHOWN)
    expect(await screen.findByText(LINK_COPY.asks({ device: TV, email: EMAIL }))).toBeTruthy()
    expect(screen.getByText(LINK_COPY.onlyIf)).toBeTruthy()
    expect(screen.getByText(SHOWN)).toBeTruthy()
    expect(mockAccount.approvedCodes).toEqual([])
  })

  it('approves on one press, says the TV is signing in, and Done leaves', async () => {
    await renderScreen({ ui: <DeviceLink /> })
    await typeCode(SHOWN)
    await fireEvent.press(await screen.findByRole('button', { name: LINK_COPY.approve }))
    expect(await screen.findByText(LINK_COPY.approvedTitle)).toBeTruthy()
    expect(mockAccount.approvedCodes).toEqual([CODE])

    await fireEvent.press(screen.getByRole('button', { name: LINK_COPY.done }))
    expect(mockBack).toHaveBeenCalledTimes(1)
  })

  it('leaves without approving when it is not the viewer’s TV', async () => {
    await renderScreen({ ui: <DeviceLink /> })
    await typeCode(SHOWN)
    await fireEvent.press(await screen.findByRole('button', { name: LINK_COPY.cancel }))
    expect(mockBack).toHaveBeenCalledTimes(1)
    expect(mockAccount.approvedCodes).toEqual([])
  })

  it('says a code no TV waits on is not waiting, and asks for another', async () => {
    await renderScreen({ ui: <DeviceLink /> })
    await typeCode('ZZZZ-ZZZZ')
    expect(await screen.findByText(LINK_COPY.unknownTitle)).toBeTruthy()
    expect(screen.getByText(LINK_COPY.unknownLead)).toBeTruthy()
    expect(screen.getByLabelText(LINK_COPY.code)).toBeTruthy()
  })

  it('offers to try again when the account does not answer, and then asks again', async () => {
    mockIsDown = true
    await renderScreen({ ui: <DeviceLink /> })
    await typeCode(SHOWN)
    await fireEvent.press(await screen.findByRole('button', { name: LINK_COPY.tryAgain }))
    expect(await screen.findByText(LINK_COPY.confirmTitle)).toBeTruthy()
  })

  it("reads the code off the TV's QR code, past one that holds none", async () => {
    await renderScreen({ ui: <DeviceLink /> })
    await fireEvent.press(await screen.findByRole('button', { name: LINK_COPY.scan }))
    const camera = await screen.findByLabelText(LINK_COPY.camera)
    expect(screen.getByText(LINK_COPY.scanLead)).toBeTruthy()

    await fireEvent(camera, 'barcodeScanned', { data: 'https://example.com/menu' })
    expect(screen.getByLabelText(LINK_COPY.camera)).toBeTruthy()
    await fireEvent(camera, 'barcodeScanned', {
      data: `https://raven.example${DEVICE_LINK_PATH}?${DEVICE_LINK_PARAM}=${SHOWN}`,
    })
    expect(await screen.findByText(LINK_COPY.asks({ device: TV, email: EMAIL }))).toBeTruthy()
  })

  it('falls back to typing the code when the camera is refused', async () => {
    mockCamera = { granted: false, canAskAgain: false }
    await renderScreen({ ui: <DeviceLink /> })
    await fireEvent.press(await screen.findByRole('button', { name: LINK_COPY.scan }))
    expect(await screen.findByText(LINK_COPY.scanDenied)).toBeTruthy()
    expect(screen.queryByLabelText(LINK_COPY.camera)).toBeNull()

    await fireEvent.press(screen.getByRole('button', { name: LINK_COPY.typeInstead }))
    await typeCode(SHOWN)
    expect(await screen.findByText(LINK_COPY.confirmTitle)).toBeTruthy()
  })
})
