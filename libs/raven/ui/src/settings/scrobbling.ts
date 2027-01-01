import type { ScrobbleStatus } from '@raven/core'

// Where an account stands with a service: the server has no keys for it, or it is linked, or may be.
export const SCROBBLE_STATES = {
  notSetUp: 'notSetUp',
  linked: 'linked',
  unlinked: 'unlinked',
} as const

export type ScrobbleState = (typeof SCROBBLE_STATES)[keyof typeof SCROBBLE_STATES]

type ScrobbleStateProps = Pick<ScrobbleStatus, 'isAvailable' | 'username'>

export const scrobbleStateOf = ({ isAvailable, username }: ScrobbleStateProps): ScrobbleState => {
  if (!isAvailable) return SCROBBLE_STATES.notSetUp
  return username === null ? SCROBBLE_STATES.unlinked : SCROBBLE_STATES.linked
}
