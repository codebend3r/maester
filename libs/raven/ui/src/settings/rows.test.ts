import { describe, expect, it } from 'bun:test'
import { profileStandingOf } from '@/settings/rows'

const email = 'ada@maester.test'

describe('profileStandingOf', () => {
  it('gives the address under a username, and says whose server it is', () => {
    expect(profileStandingOf({ username: 'ada', email, isOwner: false })).toBe(email)
    expect(profileStandingOf({ username: 'ada', email, isOwner: true })).toBe(`${email} · Owner`)
  })

  it('never repeats an address that is already the name', () => {
    expect(profileStandingOf({ username: null, email, isOwner: true })).toBe('Owner')
    expect(profileStandingOf({ username: null, email, isOwner: false })).toBe('')
  })
})
