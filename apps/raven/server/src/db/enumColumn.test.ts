import { MATCH_STATES, isMatchState } from '@raven/core'
import { describe, expect, it } from 'vitest'
import { enumColumn } from '@/db/enumColumn'

describe('enumColumn', () => {
  it('reads a value it knows as that value', () => {
    expect(
      enumColumn({
        value: MATCH_STATES.matched,
        guard: isMatchState,
        unknownAs: MATCH_STATES.pending,
      }),
    ).toBe(MATCH_STATES.matched)
  })

  it('reads a value a newer release wrote as its fallback', () => {
    expect(
      enumColumn({
        value: 'from-a-newer-release',
        guard: isMatchState,
        unknownAs: MATCH_STATES.pending,
      }),
    ).toBe(MATCH_STATES.pending)
  })
})
