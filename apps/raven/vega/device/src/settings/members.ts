import { type Account, MEMBER_STATUSES, type MemberStatusChange } from '@raven/core'
import { SETTING_ROWS, USERS_ACTION_COPY } from '@raven/ui/settings'

const { users: COPY } = SETTING_ROWS

type MemberStatus = Account['status']

// What the owner may do to an account.
const MEMBER_ACTION_KEYS = {
  approve: 'approve',
  restore: 'restore',
  suspend: 'suspend',
  remove: 'remove',
} as const

type MemberActionKey = (typeof MEMBER_ACTION_KEYS)[keyof typeof MEMBER_ACTION_KEYS]

export type MemberAction = {
  label: string
  // The access it gives the account.
  status: MemberStatusChange['status']
  // What it asks before it does it; null for what takes nothing away and opens nothing again.
  ask: { titleFor: (email: string) => string; note: string } | null
}

const MEMBER_ACTIONS = {
  [MEMBER_ACTION_KEYS.approve]: {
    label: USERS_ACTION_COPY.approve,
    status: MEMBER_STATUSES.approved,
    ask: null,
  },
  [MEMBER_ACTION_KEYS.restore]: {
    label: USERS_ACTION_COPY.restore,
    status: MEMBER_STATUSES.approved,
    ask: { titleFor: COPY.restoreAsk, note: COPY.restoreHint },
  },
  [MEMBER_ACTION_KEYS.suspend]: {
    label: COPY.suspend,
    status: MEMBER_STATUSES.suspended,
    ask: { titleFor: COPY.suspendAsk, note: COPY.suspendHint },
  },
  [MEMBER_ACTION_KEYS.remove]: {
    label: USERS_ACTION_COPY.remove,
    status: MEMBER_STATUSES.revoked,
    ask: { titleFor: COPY.removeAsk, note: COPY.removeHint },
  },
} as const satisfies Record<MemberActionKey, MemberAction>

const ACTIONS_BY_STATUS = {
  [MEMBER_STATUSES.pending]: [MEMBER_ACTIONS.approve, MEMBER_ACTIONS.remove],
  [MEMBER_STATUSES.approved]: [MEMBER_ACTIONS.suspend, MEMBER_ACTIONS.remove],
  [MEMBER_STATUSES.suspended]: [MEMBER_ACTIONS.restore, MEMBER_ACTIONS.remove],
  [MEMBER_STATUSES.revoked]: [MEMBER_ACTIONS.approve],
} as const satisfies Record<MemberStatus, readonly MemberAction[]>

type MemberActionsOfProps = Pick<Account, 'status'>

// What may be done to an account as it stands, the likeliest first.
export const memberActionsOf = ({ status }: MemberActionsOfProps): readonly MemberAction[] =>
  ACTIONS_BY_STATUS[status]
