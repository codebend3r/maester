import { describe, expect, it } from 'bun:test'
import { HTTP_STATUSES } from '@shared/http'
import { ApiError } from '@/apiClient/transport'
import { AUTH_REFUSALS, MEMBER_STATUSES } from '@/contract'
import {
  DEFAULT_ADMIN_EMAIL,
  isSuspendedAnswer,
  signedUpLabel,
  suspensionContactOf,
} from '@/membership'

const refusedFor = (reason: (typeof AUTH_REFUSALS)[keyof typeof AUTH_REFUSALS]) =>
  new ApiError({
    status: HTTP_STATUSES.forbidden,
    message: 'Refused.',
    refusal: { reason, message: 'Refused.' },
  })

describe('suspensionContactOf', () => {
  it("names the server's admin address, as a link and in the whole sentence", () => {
    expect(suspensionContactOf({ config: { adminEmail: 'owner@example.com' } })).toEqual({
      contact: 'owner@example.com',
      mailto: 'mailto:owner@example.com',
      sentence: 'Your account is currently suspended. Email owner@example.com to ask about it.',
    })
  })

  it('falls back to the default address when the server names none, or has not answered', () => {
    expect(suspensionContactOf({ config: {} }).contact).toBe(DEFAULT_ADMIN_EMAIL)
    expect(suspensionContactOf({ config: undefined }).mailto).toBe(`mailto:${DEFAULT_ADMIN_EMAIL}`)
  })
})

describe('isSuspendedAnswer', () => {
  it('reads a suspension from the account or from a refusal', () => {
    expect(isSuspendedAnswer({ account: { status: MEMBER_STATUSES.suspended }, error: null })).toBe(
      true,
    )
    expect(
      isSuspendedAnswer({ account: undefined, error: refusedFor(AUTH_REFUSALS.suspended) }),
    ).toBe(true)
  })

  it('says nothing of any other status or refusal', () => {
    expect(isSuspendedAnswer({ account: { status: MEMBER_STATUSES.approved }, error: null })).toBe(
      false,
    )
    expect(isSuspendedAnswer({ account: { status: MEMBER_STATUSES.revoked }, error: null })).toBe(
      false,
    )
    expect(
      isSuspendedAnswer({ account: undefined, error: refusedFor(AUTH_REFUSALS.revoked) }),
    ).toBe(false)
    expect(isSuspendedAnswer({ account: undefined, error: new Error('Offline') })).toBe(false)
    expect(isSuspendedAnswer({ account: undefined, error: null })).toBe(false)
  })
})

describe('signedUpLabel', () => {
  it('names the date and a 12 hour time in the zone asked for', () => {
    expect(signedUpLabel({ signedUpAt: '2026-11-28T14:04:00+00:00', timeZone: 'UTC' })).toBe(
      'Signed up Nov 28, 2026, 2:04 PM',
    )
    expect(
      signedUpLabel({ signedUpAt: '2026-11-28T14:04:00+00:00', timeZone: 'America/New_York' }),
    ).toBe('Signed up Nov 28, 2026, 9:04 AM')
  })

  it('says nothing without a time, or of one that is not a date', () => {
    expect(signedUpLabel({ signedUpAt: undefined })).toBeNull()
    expect(signedUpLabel({ signedUpAt: 'yesterday' })).toBeNull()
  })
})
