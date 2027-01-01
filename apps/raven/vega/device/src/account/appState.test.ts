import { describe, expect, it } from 'bun:test'
import { MEMBER_STATUSES } from '@raven/core'

import { APP_STATES, appStateOf } from '@/account/appState'

const SIGNED_IN = {
  isBypassed: false,
  hasPrefs: true,
  isLoaded: true,
  isSignedIn: true,
  account: { status: MEMBER_STATUSES.approved },
  isAsking: false,
}

describe('appStateOf', () => {
  it('opens straight on Raven for a test build, whose server takes no sign-in', () => {
    expect(appStateOf({ ...SIGNED_IN, isBypassed: true, isLoaded: false, isSignedIn: false })).toBe(
      APP_STATES.ready,
    )
  })

  it("waits for this TV's preferences, whoever is watching", () => {
    expect(appStateOf({ ...SIGNED_IN, hasPrefs: false })).toBe(APP_STATES.loading)
    expect(appStateOf({ ...SIGNED_IN, isBypassed: true, hasPrefs: false })).toBe(APP_STATES.loading)
  })

  it('asks for the account only once the kept session is read and holds nobody', () => {
    const signedOut = { ...SIGNED_IN, isSignedIn: false, account: undefined }
    expect(appStateOf({ ...signedOut, isLoaded: false })).toBe(APP_STATES.loading)
    expect(appStateOf(signedOut)).toBe(APP_STATES.signIn)
  })

  it('waits for the server to say who is watching, and lets the screens say it is out of reach', () => {
    const unanswered = { ...SIGNED_IN, account: undefined }
    expect(appStateOf({ ...unanswered, isAsking: true })).toBe(APP_STATES.loading)
    expect(appStateOf(unanswered)).toBe(APP_STATES.ready)
  })

  it('holds back every account but an approved one', () => {
    expect(appStateOf(SIGNED_IN)).toBe(APP_STATES.ready)
    const { approved: _approved, ...held } = MEMBER_STATUSES
    expect(
      Object.values(held).map((status) => appStateOf({ ...SIGNED_IN, account: { status } })),
    ).toEqual([APP_STATES.held, APP_STATES.held, APP_STATES.held])
  })
})
