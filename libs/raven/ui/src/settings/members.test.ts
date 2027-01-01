import { describe, expect, it } from 'bun:test'
import { type Account, DATE_FORMATS, MEMBER_STATUSES, signedUpLabel } from '@raven/core'
import { memberGroupsOf, memberOfferOf, memberStandingOf } from '@/settings/members'
import { SETTING_ROWS } from '@/settings/rows'

const memberOf = (account: Partial<Account>): Account => ({
  id: 'account-1',
  email: 'mika@example.com',
  status: MEMBER_STATUSES.approved,
  isOwner: false,
  ...account,
})

describe('memberGroupsOf', () => {
  it('tells who waits, who is in, and everyone with no access, whichever way they lost it', () => {
    const removed = memberOf({ id: 'a', status: MEMBER_STATUSES.revoked })
    const approved = memberOf({ id: 'b' })
    const waiting = memberOf({ id: 'c', status: MEMBER_STATUSES.pending })
    const suspended = memberOf({ id: 'd', status: MEMBER_STATUSES.suspended })
    const groups = memberGroupsOf([removed, approved, waiting, suspended])
    expect(Object.values(groups).map(({ heading, members }) => [heading, members])).toEqual([
      [SETTING_ROWS.users.waiting, [waiting]],
      [SETTING_ROWS.users.approved, [approved]],
      [SETTING_ROWS.users.noAccess, [removed, suspended]],
    ])
  })
})

describe('memberOfferOf', () => {
  it('lets in whoever is out, and takes nothing more from an account already removed', () => {
    expect(memberOfferOf(memberOf({ status: MEMBER_STATUSES.approved })).letIn).toBeNull()
    expect(memberOfferOf(memberOf({ status: MEMBER_STATUSES.pending })).letIn?.label).toBe(
      'Approve',
    )
    expect(memberOfferOf(memberOf({ status: MEMBER_STATUSES.suspended })).letIn?.label).toBe(
      'Restore access',
    )
    const removed = memberOfferOf(memberOf({ status: MEMBER_STATUSES.revoked }))
    expect([removed.canReset, removed.canRemove]).toEqual([false, false])
  })

  it('offers nothing on the owner, who cannot lose access here', () => {
    expect(memberOfferOf(memberOf({ isOwner: true }))).toEqual({
      letIn: null,
      canReset: false,
      canRemove: false,
    })
  })
})

describe('memberStandingOf', () => {
  const format = DATE_FORMATS.monthFirst
  const signedUpAt = '2026-11-04T12:00:00.000Z'

  it('says how access was lost, then when the account signed up', () => {
    const signedUp = signedUpLabel({ signedUpAt, format })
    const suspended = memberOf({ status: MEMBER_STATUSES.suspended, signedUpAt })
    expect(memberStandingOf({ member: suspended, format })).toBe(`Suspended · ${signedUp}`)
    expect(memberStandingOf({ member: memberOf({ signedUpAt }), format })).toBe(signedUp)
  })

  it('says nothing of an approved account whose day is not known', () => {
    expect(memberStandingOf({ member: memberOf({}), format })).toBeNull()
  })
})
