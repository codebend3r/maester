import { oneOf } from '@raven/core'

/**
 * The two instances a release on Vhagar runs side by side (README, "Releases
 * without downtime"): the new one starts in the slot the running one is not
 * in, and the running one drains.
 */
export const DEPLOY_SLOTS = { blue: 'blue', green: 'green' } as const
export type DeploySlot = (typeof DEPLOY_SLOTS)[keyof typeof DEPLOY_SLOTS]

/** The environment variable that names the instance's slot; unset outside the blue and green pair. */
export const DEPLOY_ENV = { slot: 'RAVEN_DEPLOY_SLOT' } as const

/** The DI token the instance's slot, or null, is provided under. */
export const DEPLOY_SLOT = Symbol('DEPLOY_SLOT')

/**
 * The first character of every ticket, HLS capability and HLS session id an
 * instance mints, so the front proxy (`apps/raven/vhagar-proxy.conf`) sends a
 * request carrying one back to the instance that holds it in memory.
 */
const SLOT_MARKS = { blue: 'B', green: 'G' } as const satisfies Record<DeploySlot, string>

const isDeploySlot = oneOf(Object.values(DEPLOY_SLOTS))

/** A missing or unknown slot is none: the server runs alone and marks nothing. */
export const readDeploySlot = (value: string | undefined): DeploySlot | null => {
  const trimmed = value?.trim() ?? ''
  return isDeploySlot(trimmed) ? trimmed : null
}

type MarkedBySlotProps = {
  /** Random base64url, whose first character the mark takes the place of. */
  secret: string
  slot: DeploySlot | null
}

/**
 * The secret with its first character the slot's mark. Its length and
 * alphabet stay, so every client's guard and every route's still pass it.
 */
export const markedBySlot = ({ secret, slot }: MarkedBySlotProps): string =>
  slot === null ? secret : `${SLOT_MARKS[slot]}${secret.slice(1)}`
