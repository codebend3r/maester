import { describe, expect, it } from 'bun:test'
import { DEVICE_LINK_PARAM, DEVICE_LINK_PATH } from '@raven/core'

import { CODE_ACTIONS, NO_CODE, codeEntryAfter } from '@/account/deviceApproval'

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
