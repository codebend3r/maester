import { describe, expect, it } from 'bun:test'
import { RESET_NOTICES } from '@raven/core'

import { SIGN_IN_COPY } from '@/copy/screens'
import { resetNoticeOf } from '@/signIn/resetNotice'

describe('resetNoticeOf', () => {
  it('says nothing before Forgot password? was pressed', () => {
    expect(resetNoticeOf({ notice: null, email: '' })).toEqual({ email: null, banner: null })
  })

  it('marks the email field when no address was typed, until one is', () => {
    expect(resetNoticeOf({ notice: RESET_NOTICES.needsEmail, email: '  ' })).toEqual({
      email: SIGN_IN_COPY.enterEmail,
      banner: null,
    })
    expect(resetNoticeOf({ notice: RESET_NOTICES.needsEmail, email: 'a@b.c' })).toEqual({
      email: null,
      banner: null,
    })
  })

  it('says the link is on its way, which is no alert', () => {
    expect(resetNoticeOf({ notice: RESET_NOTICES.sent, email: 'a@b.c' })).toEqual({
      email: null,
      banner: { text: SIGN_IN_COPY.resetSent, isAlert: false },
    })
  })

  it.each([
    { notice: RESET_NOTICES.rateLimited, text: SIGN_IN_COPY.resetRateLimited },
    { notice: RESET_NOTICES.unreachable, text: SIGN_IN_COPY.unreachable },
  ])('says $notice as an alert', ({ notice, text }) => {
    expect(resetNoticeOf({ notice, email: 'a@b.c' }).banner).toEqual({ text, isAlert: true })
  })
})
