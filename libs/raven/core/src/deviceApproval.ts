import { DEVICE_LINK_PARAM, DEVICE_LINK_PATH, cleanDeviceCode } from '@/contract'
import { fromQueryString } from '@/query'

/*
 * Approving the code a TV shows, the half every signed-in app shares: reading a code out of
 * whatever a camera scanned, and where an approve screen stands as it asks the database about it.
 * Each app draws the states its own way; the calls are the account's own client's
 * (`deviceSignInRequest`, `approveDeviceSignIn`).
 */

/** A code read alone: two groups of four letters, with or without the dash between them. */
const BARE_CODE = /^\s*[a-z]{4}-?[a-z]{4}\s*$/i

/** The query an address carries, or null for one with none or with an escape that does not decode. */
const queryOf = (address: string): Record<string, string> | null => {
  const queryAt = address.indexOf('?')
  if (queryAt === -1) return null
  const [query = ''] = address.slice(queryAt + 1).split('#')
  try {
    return fromQueryString(query)
  } catch {
    return null
  }
}

/**
 * The code a scanned QR code carries: a TV's, which holds raven web's `/link?code=` address, or a
 * code on its own; null for anything else, so a stray QR code in the camera's view changes nothing.
 */
export const scannedDeviceCode = (scanned: string): string | null => {
  if (BARE_CODE.test(scanned)) return cleanDeviceCode(scanned)
  const [path = ''] = scanned.split('?')
  if (!path.endsWith(DEVICE_LINK_PATH)) return null
  return cleanDeviceCode(queryOf(scanned)?.[DEVICE_LINK_PARAM] ?? '')
}

/** Where an approve screen stands with the code it holds. */
export const DEVICE_APPROVAL_STATES = {
  /** No code yet, or not a whole one: the screen asks for it, by scanning or typing. */
  enter: 'enter',
  checking: 'checking',
  /** The database knows no such waiting code. */
  unknown: 'unknown',
  confirm: 'confirm',
  approved: 'approved',
  failed: 'failed',
} as const

export type DeviceApprovalState =
  (typeof DEVICE_APPROVAL_STATES)[keyof typeof DEVICE_APPROVAL_STATES]

type DeviceApprovalStateOfProps = {
  /** Whether the account's own client is there to ask with; a session reaches it a moment late. */
  canAsk: boolean
  code: string | null
  /** The device the code belongs to: undefined until asked, null when no code waits. */
  deviceName: string | null | undefined
  /** Whether the approval took: undefined until asked. */
  isApproved: boolean | undefined
  isFailed: boolean
}

/** The state an approve screen draws, from its code and what the database has answered so far. */
export const deviceApprovalStateOf = ({
  canAsk,
  code,
  deviceName,
  isApproved,
  isFailed,
}: DeviceApprovalStateOfProps): DeviceApprovalState => {
  if (code === null) return DEVICE_APPROVAL_STATES.enter
  if (!canAsk) return DEVICE_APPROVAL_STATES.checking
  if (isApproved) return DEVICE_APPROVAL_STATES.approved
  if (isFailed) return DEVICE_APPROVAL_STATES.failed
  // An approval that did not take found the code spent or run out in the meantime.
  if (deviceName === null || isApproved === false) return DEVICE_APPROVAL_STATES.unknown
  return deviceName === undefined ? DEVICE_APPROVAL_STATES.checking : DEVICE_APPROVAL_STATES.confirm
}
