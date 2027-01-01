import { type Account, type DateFormat, MEMBER_STATUSES, signedUpLabel } from '@raven/core'
import { USERS_ACTION_COPY as ACTIONS } from '@/settings/adminCopy'
import { SETTING_ROWS } from '@/settings/rows'

const ROWS = SETTING_ROWS.users

type MemberStatus = Account['status']

type MemberGroup = {
  heading: string
  statuses: readonly MemberStatus[]
  // What it says when nobody is in it.
  nobody: string
  // What its accounts' menu does, where they have one to explain.
  note: string | null
}

// The accounts by how far into Raven each may go: waiting, let in, and signed up but let in no further.
const MEMBER_GROUPS = {
  waiting: {
    heading: ROWS.waiting,
    statuses: [MEMBER_STATUSES.pending],
    nobody: 'No one is waiting for approval.',
    note: null,
  },
  approved: {
    heading: ROWS.approved,
    statuses: [MEMBER_STATUSES.approved],
    nobody: 'No one is approved yet.',
    note: 'The menu sends a password reset, suspends an account or removes its access.',
  },
  noAccess: {
    heading: ROWS.noAccess,
    statuses: [MEMBER_STATUSES.suspended, MEMBER_STATUSES.revoked],
    nobody: 'No one is suspended or removed.',
    note: null,
  },
} as const satisfies Record<string, MemberGroup>

type MemberGroupKey = keyof typeof MEMBER_GROUPS

export type MembersIn = Omit<MemberGroup, 'statuses'> & { members: readonly Account[] }

type MemberGroups = Record<MemberGroupKey, MembersIn>

type MembersInProps = { members: readonly Account[]; group: MemberGroup }

const membersIn = ({ members, group: { statuses, ...words } }: MembersInProps): MembersIn => ({
  ...words,
  members: members.filter(({ status }) => statuses.includes(status)),
})

// The accounts in their groups, each group with its words, in the server's order.
export const memberGroupsOf = (members: readonly Account[]): MemberGroups => ({
  waiting: membersIn({ members, group: MEMBER_GROUPS.waiting }),
  approved: membersIn({ members, group: MEMBER_GROUPS.approved }),
  noAccess: membersIn({ members, group: MEMBER_GROUPS.noAccess }),
})

type MemberOffer = {
  // The button that lets the account in, and its name aloud among many rows; none once it is in.
  letIn: { label: string; nameFor: (email: string) => string } | null
  // Every account that can still sign in may be sent a password reset; a removed one cannot use this Raven.
  canReset: boolean
  canRemove: boolean
}

const APPROVE = { label: ACTIONS.approve, nameFor: ACTIONS.approveFor } as const
const RESTORE = { label: ACTIONS.restore, nameFor: ACTIONS.restoreFor } as const

const OFFERS = {
  [MEMBER_STATUSES.pending]: { letIn: APPROVE, canReset: true, canRemove: true },
  [MEMBER_STATUSES.approved]: { letIn: null, canReset: true, canRemove: true },
  [MEMBER_STATUSES.suspended]: { letIn: RESTORE, canReset: true, canRemove: true },
  [MEMBER_STATUSES.revoked]: { letIn: APPROVE, canReset: false, canRemove: false },
} as const satisfies Record<MemberStatus, MemberOffer>

const NOTHING = { letIn: null, canReset: false, canRemove: false } as const satisfies MemberOffer

type MemberOfferProps = Pick<Account, 'status' | 'isOwner'>

/**
 * What an account's row offers. The owner's offers nothing: the owner cannot lose access from
 * here, and resets their own password from the sign-in page.
 */
export const memberOfferOf = ({ status, isOwner }: MemberOfferProps): MemberOffer =>
  isOwner ? NOTHING : OFFERS[status]

// How a status is said under the address, where its group holds more than one.
const STATUS_WORDS = {
  [MEMBER_STATUSES.pending]: null,
  [MEMBER_STATUSES.approved]: null,
  [MEMBER_STATUSES.suspended]: ROWS.suspended,
  [MEMBER_STATUSES.revoked]: ROWS.removed,
} as const satisfies Record<MemberStatus, string | null>

type MemberStandingProps = { member: Account; format: DateFormat }

// The line under an account's address: how it lost its access, and when it signed up; null for neither.
export const memberStandingOf = ({ member, format }: MemberStandingProps): string | null => {
  const said = [
    STATUS_WORDS[member.status],
    signedUpLabel({ signedUpAt: member.signedUpAt, format }),
  ].filter((part) => part !== null)
  return said.length === 0 ? null : said.join(' · ')
}
