import { describe, expect, it } from 'bun:test'
import { DEVICE_LINK_PARAM, DEVICE_LINK_PATH } from '@raven/core'

import {
  CODE_ACTIONS,
  type DeviceApprover,
  NO_CODE,
  codeEntryAfter,
  deviceRequestQueryOf,
} from '@/account/deviceApproval'

const CODE = 'BCDFGHJK'
const TV_LINK = `https://raven.example${DEVICE_LINK_PATH}?${DEVICE_LINK_PARAM}=BCDF-GHJK`

describe('codeEntryAfter', () => {
  it('keeps a typed code as the database does, in any case and with or without its dash', () => {
    expect(
      codeEntryAfter({ entry: NO_CODE, action: { kind: CODE_ACTIONS.typed, text: 'bcdf ghjk' } }),
    ).toEqual({ code: CODE, isScanning: false })
    expect(
      codeEntryAfter({ entry: NO_CODE, action: { kind: CODE_ACTIONS.typed, text: 'BCDF-GHJK' } }),
    ).toEqual({ code: CODE, isScanning: false })
  })

  it('holds no code for one typed half way', () => {
    const entry = { code: CODE, isScanning: false }
    expect(codeEntryAfter({ entry, action: { kind: CODE_ACTIONS.typed, text: 'BCD' } })).toEqual(
      NO_CODE,
    )
  })

  it("takes the code out of a TV's QR code and leaves the camera", () => {
    const scanning = { code: null, isScanning: true }
    expect(
      codeEntryAfter({ entry: scanning, action: { kind: CODE_ACTIONS.scanned, text: TV_LINK } }),
    ).toEqual({ code: CODE, isScanning: false })
  })

  it('keeps looking past a QR code that holds no code', () => {
    const scanning = { code: null, isScanning: true }
    expect(
      codeEntryAfter({
        entry: scanning,
        action: { kind: CODE_ACTIONS.scanned, text: 'https://example.com/menu' },
      }),
    ).toBe(scanning)
  })

  it('opens and leaves the camera, keeping the code held', () => {
    const held = { code: CODE, isScanning: false }
    const opened = codeEntryAfter({ entry: held, action: { kind: CODE_ACTIONS.scan } })
    expect(opened).toEqual({ code: CODE, isScanning: true })
    expect(codeEntryAfter({ entry: opened, action: { kind: CODE_ACTIONS.type } })).toEqual(held)
  })
})

/** An account that knows one waiting TV, and the codes it was asked about. */
const approverOf = () => {
  const asked: string[] = []
  const approver: DeviceApprover = {
    deviceSignInRequest: async ({ code }) => {
      asked.push(code)
      return code === CODE ? 'Living room TV' : null
    },
    approveDeviceSignIn: async ({ code }) => code === CODE,
  }
  return { approver, asked }
}

describe('deviceRequestQueryOf', () => {
  it('asks the account which device waits on the code, keyed by who asks', async () => {
    const { approver, asked } = approverOf()
    const query = deviceRequestQueryOf({ approver, userId: 'user', code: CODE })
    expect(query.queryKey.slice(1)).toEqual(['user', CODE])
    expect(query.enabled).toBe(true)
    expect(await query.queryFn()).toBe('Living room TV')
    expect(asked).toEqual([CODE])
  })

  it('keeps no answer and asks no second time by itself', () => {
    const { approver } = approverOf()
    expect(deviceRequestQueryOf({ approver, userId: 'user', code: CODE })).toMatchObject({
      gcTime: 0,
      staleTime: 0,
      retry: false,
    })
  })

  it('asks nothing before someone is signed in, or without a whole code', () => {
    const { approver } = approverOf()
    expect(deviceRequestQueryOf({ approver, userId: null, code: CODE }).enabled).toBe(false)
    expect(deviceRequestQueryOf({ approver, userId: 'user', code: null }).enabled).toBe(false)
  })
})
