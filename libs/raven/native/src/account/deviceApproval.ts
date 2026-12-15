import { DEVICE_APPROVAL_STATES, cleanDeviceCode, scannedDeviceCode } from '@raven/core'

/**
 * Approving the code a TV shows, from a phone or a tablet signed in: the code typed or read off
 * the TV by the camera, the lookup of the device it belongs to and the approval itself. Core
 * holds the states (`deviceApprovalStateOf`); this is what the device apps add around them.
 */

// What an approve screen shows: where the approval stands, or the camera while it looks for the code.
export const DEVICE_APPROVAL_VIEWS = { ...DEVICE_APPROVAL_STATES, scan: 'scan' } as const

export type DeviceApprovalView = (typeof DEVICE_APPROVAL_VIEWS)[keyof typeof DEVICE_APPROVAL_VIEWS]

// The code an approve screen holds, and whether the camera is looking for one.
export type CodeEntry = { code: string | null; isScanning: boolean }

export const NO_CODE: CodeEntry = { code: null, isScanning: false }

export const CODE_ACTIONS = {
  typed: 'typed',
  scanned: 'scanned',
  scan: 'scan',
  type: 'type',
} as const

// What the viewer did: typed a code, the camera read something, or they opened or left the camera.
export type CodeAction =
  | { kind: typeof CODE_ACTIONS.typed; text: string }
  | { kind: typeof CODE_ACTIONS.scanned; text: string }
  | { kind: typeof CODE_ACTIONS.scan }
  | { kind: typeof CODE_ACTIONS.type }

type CodeEntryAfterProps = { entry: CodeEntry; action: CodeAction }

/**
 * The code once the viewer acted: a typed one as the database keeps it (none when it is not a
 * whole code), a scanned one only when the QR code held one, so a stray QR code in view changes
 * nothing and the camera keeps looking.
 */
export const codeEntryAfter = ({ entry, action }: CodeEntryAfterProps): CodeEntry => {
  switch (action.kind) {
    case CODE_ACTIONS.typed:
      return { code: cleanDeviceCode(action.text), isScanning: false }
    case CODE_ACTIONS.scanned: {
      const code = scannedDeviceCode(action.text)
      return code === null ? entry : { code, isScanning: false }
    }
    case CODE_ACTIONS.scan:
      return { ...entry, isScanning: true }
    case CODE_ACTIONS.type:
      return { ...entry, isScanning: false }
    default: {
      const unreachable: never = action
      return unreachable
    }
  }
}
