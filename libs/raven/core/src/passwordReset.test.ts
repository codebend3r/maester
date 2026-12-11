import { describe, expect, it } from 'bun:test'

import { RESET_NOTICES, resetOutcomeOf } from '@/passwordReset'

describe('resetOutcomeOf', () => {
  it('reads an accepted request as sent', () => {
    expect(resetOutcomeOf({ status: 200 })).toBe(RESET_NOTICES.sent)
  })

  it('reads a refused address as sent, so it says nothing about who has an account', () => {
    expect(resetOutcomeOf({ status: 400 })).toBe(RESET_NOTICES.sent)
    expect(resetOutcomeOf({ status: 422 })).toBe(RESET_NOTICES.sent)
  })

  it('tells a request made too soon apart', () => {
    expect(resetOutcomeOf({ status: 429 })).toBe(RESET_NOTICES.rateLimited)
  })

  it('reads no answer and a failing service as out of reach', () => {
    expect(resetOutcomeOf({ status: null })).toBe(RESET_NOTICES.unreachable)
    expect(resetOutcomeOf({ status: 0 })).toBe(RESET_NOTICES.unreachable)
    expect(resetOutcomeOf({ status: 503 })).toBe(RESET_NOTICES.unreachable)
  })
})
