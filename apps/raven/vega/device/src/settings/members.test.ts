import { describe, expect, it } from 'bun:test'
import { MEMBER_STATUSES } from '@raven/core'

import { memberActionsOf } from '@/settings/members'

describe('memberActionsOf', () => {
  it('approves without asking, and asks before it suspends, removes or restores an account', () => {
    const asking = Object.values(MEMBER_STATUSES).flatMap((status) =>
      memberActionsOf({ status }).map((action) => ({ from: status, to: action.status, ...action })),
    )
    expect(asking.filter(({ ask }) => ask === null).map(({ from, to }) => [from, to])).toEqual([
      [MEMBER_STATUSES.pending, MEMBER_STATUSES.approved],
      [MEMBER_STATUSES.revoked, MEMBER_STATUSES.approved],
    ])
  })

  it('never offers the access an account already has', () => {
    const same = Object.values(MEMBER_STATUSES).filter((status) =>
      memberActionsOf({ status }).some((action) => action.status === status),
    )
    expect(same).toEqual([])
  })
})
