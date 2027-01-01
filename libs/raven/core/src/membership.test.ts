import { describe, expect, it } from 'bun:test'
import { HTTP_STATUSES } from '@shared/http'
import { ApiError } from '@/apiClient/transport'
import { AUTH_REFUSALS, MEMBER_STATUSES } from '@/contract'
import { DATE_FORMATS } from '@/dateFormats'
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
  const signedUpAt = new Date(2026, 10, 28, 14, 4).toISOString()

  it('names the day as the account writes dates, and a 12 hour time', () => {
    expect(signedUpLabel({ signedUpAt, format: DATE_FORMATS.monthFirst })).toMatch(
      /^Signed up Nov 28, 2026, 2:04\sPM$/,
    )
    expect(signedUpLabel({ signedUpAt, format: DATE_FORMATS.dayFirst })).toMatch(
      /^Signed up 28 Nov 2026, 2:04\sPM$/,
    )
  })

  it('says nothing without a time, or of one that is not a date', () => {
    const format = DATE_FORMATS.monthFirst
    expect(signedUpLabel({ signedUpAt: undefined, format })).toBeNull()
    expect(signedUpLabel({ signedUpAt: 'yesterday', format })).toBeNull()
  })
})
