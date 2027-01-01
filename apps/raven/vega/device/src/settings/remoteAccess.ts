import { REMOTE_ACCESS_STATES, type RemoteAccessStatus } from '@raven/core'
import {
  REMOTE_ACCESS_SHARED_COPY,
  REMOTE_ACCESS_STATUS_COPY,
  remoteCheckedLineOf,
  remoteWarningOf,
} from '@raven/ui/settings'

import { VEGA_COPY } from '@/copy'

// Whether Raven is reachable from outside, as its row says it: the answer, and when or why under it.
export type ReachableFact = { value: string; hint: string | null }

export const reachableFactOf = (status: RemoteAccessStatus): ReachableFact => {
  switch (status.state) {
    case REMOTE_ACCESS_STATES.reachable:
      return {
        value: VEGA_COPY.marks.yes,
        hint: remoteWarningOf(status) ?? remoteCheckedLineOf(status),
      }
    case REMOTE_ACCESS_STATES.unreachable:
      return { value: VEGA_COPY.marks.no, hint: remoteWarningOf(status) }
    case REMOTE_ACCESS_STATES.disabled:
    case REMOTE_ACCESS_STATES.unconfigured:
      return { value: VEGA_COPY.marks.no, hint: REMOTE_ACCESS_STATUS_COPY[status.state] }
    case REMOTE_ACCESS_STATES.unchecked:
      return {
        value: REMOTE_ACCESS_SHARED_COPY.unknownAddress,
        hint: REMOTE_ACCESS_STATUS_COPY[status.state],
      }
    default: {
      const unreachable: never = status
      return unreachable
    }
  }
}
