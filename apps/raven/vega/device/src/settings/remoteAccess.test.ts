import { describe, expect, it } from 'bun:test'
import { REACHABILITY_PROBLEMS, REMOTE_ACCESS_STATES } from '@raven/core'
import {
  REACHABILITY_PROBLEM_COPY,
  REMOTE_ACCESS_SHARED_COPY,
  REMOTE_ACCESS_STATUS_COPY,
} from '@raven/ui/settings'

import { VEGA_COPY } from '@/copy'
import { reachableFactOf } from '@/settings/remoteAccess'

const CHECK = {
  publicAddress: '203.0.113.7',
  resolved: ['203.0.113.7'],
  checkedAt: '2026-11-20T15:00:00.000Z',
}

describe('reachableFactOf', () => {
  it('says yes with when it was checked, and no with why', () => {
    const reached = reachableFactOf({
      state: REMOTE_ACCESS_STATES.reachable,
      isClientAddressForwarded: true,
      ...CHECK,
    })
    expect(reached.value).toBe(VEGA_COPY.marks.yes)
    expect(reached.hint).toStartWith('Checked at ')
    expect(
      reachableFactOf({
        state: REMOTE_ACCESS_STATES.unreachable,
        problem: REACHABILITY_PROBLEMS.timeout,
        ...CHECK,
      }),
    ).toEqual({
      value: VEGA_COPY.marks.no,
      hint: REACHABILITY_PROBLEM_COPY[REACHABILITY_PROBLEMS.timeout],
    })
  })

  it('warns of a proxy that hides who is watching', () => {
    const { value, hint } = reachableFactOf({
      state: REMOTE_ACCESS_STATES.reachable,
      isClientAddressForwarded: false,
      ...CHECK,
    })
    expect(value).toBe(VEGA_COPY.marks.yes)
    expect(hint).toBe(REMOTE_ACCESS_SHARED_COPY.notForwarded)
  })

  it('claims neither while no check could look', () => {
    const { value, hint } = reachableFactOf({ state: REMOTE_ACCESS_STATES.unchecked })
    expect([VEGA_COPY.marks.yes, VEGA_COPY.marks.no]).not.toContain(value)
    expect(hint).toBe(REMOTE_ACCESS_STATUS_COPY[REMOTE_ACCESS_STATES.unchecked])
  })
})
