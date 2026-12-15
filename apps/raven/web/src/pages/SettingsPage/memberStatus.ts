import { MEMBER_STATUSES } from '@raven/core'

export type MemberStatus = (typeof MEMBER_STATUSES)[keyof typeof MEMBER_STATUSES]
