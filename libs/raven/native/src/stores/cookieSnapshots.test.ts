import { describe, expect, it } from 'bun:test'
import { SERVER_COOKIES } from '@raven/core'

import { noteCookies, unlockEndOf, unlockNow, useCookieSnapshots } from '@/stores/cookieSnapshots'

const SERVER_ID = 'a8d1c0f2-3b4e-4c5d-8e9f-0a1b2c3d4e5f'
const OTHER_ID = 'b9e2d1a3-4c5f-4d6e-9fa0-1b2c3d4e5f60'

// An unlock as the server signs one, ending at `endsAt`.
const unlockTo = (endsAt: number) => `${endsAt}.account.signature`

describe('cookie snapshots', () => {
  it('keeps each server apart and says the unlock only while its cookies hold a live one', () => {
    const live = unlockTo(Date.now() + 60_000)
    expect(unlockNow(SERVER_ID)).toBe(false)
    noteCookies({ serverId: SERVER_ID, cookies: { [SERVER_COOKIES.unlock]: live } })
    noteCookies({ serverId: OTHER_ID, cookies: {} })
    expect(useCookieSnapshots.getState().byServer[SERVER_ID]).toEqual({
      [SERVER_COOKIES.unlock]: live,
    })
    expect(unlockNow(SERVER_ID)).toBe(true)
    expect(unlockNow(OTHER_ID)).toBe(false)
    noteCookies({
      serverId: SERVER_ID,
      cookies: { [SERVER_COOKIES.unlock]: unlockTo(Date.now() - 1) },
    })
    expect(unlockNow(SERVER_ID)).toBe(false)
  })

  it('reads no cookies, an empty unlock and one with no expiry as no unlock', () => {
    expect(unlockEndOf(null)).toBe(0)
    expect(unlockEndOf({ [SERVER_COOKIES.unlock]: '' })).toBe(0)
    expect(unlockEndOf({ [SERVER_COOKIES.unlock]: 'token' })).toBe(0)
    expect(unlockEndOf({ [SERVER_COOKIES.unlock]: unlockTo(1234) })).toBe(1234)
  })
})
