import { describe, expect, it } from 'vitest'
import { COST_BUDGET, RequestCosts } from '@/rateLimits/requestCosts'
import { manualClock } from '@/test/clock'

const { burstMs, msPerSecond } = COST_BUDGET

const costsAndClock = () => {
  const timing = manualClock()
  const costs = new RequestCosts(timing.clock)
  // A request whose time is `client`'s.
  const requestOf = (client: string): object => {
    const request = {}
    costs.bind({ request, client })
    return request
  }
  return { costs, requestOf, advance: timing.advance }
}

describe('RequestCosts', () => {
  it('makes a client past its burst wait until the rest is given back, and no one else', () => {
    const { costs, requestOf, advance } = costsAndClock()
    costs.charge({ request: requestOf('a'), ms: burstMs })
    expect(costs.waitMs({ request: requestOf('a') })).toBe(0)
    costs.charge({ request: requestOf('a'), ms: msPerSecond * 2 })
    expect(costs.waitMs({ request: requestOf('a') })).toBe(2_000)
    expect(costs.waitMs({ request: requestOf('b') })).toBe(0)
    advance(1_500)
    expect(costs.waitMs({ request: requestOf('a') })).toBe(500)
    advance(500)
    expect(costs.waitMs({ request: requestOf('a') })).toBe(0)
  })

  it('gives back no more than was taken', () => {
    const { costs, requestOf, advance } = costsAndClock()
    costs.charge({ request: requestOf('a'), ms: 10 })
    advance(3_600_000)
    costs.charge({ request: requestOf('a'), ms: burstMs + msPerSecond })
    expect(costs.waitMs({ request: requestOf('a') })).toBe(1_000)
  })

  it('counts what work took, a failed one too, and nothing for a request bound to no one', () => {
    const { costs, requestOf } = costsAndClock()
    // Holds the thread as a slow read does.
    const busy = () => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 5)
    const request = requestOf('a')
    costs.charge({ request, ms: burstMs })
    expect(() =>
      costs.measured({
        request,
        work: () => {
          busy()
          throw new Error('broken')
        },
      }),
    ).toThrow('broken')
    expect(costs.waitMs({ request })).toBeGreaterThan(0)
    const unbound = {}
    expect(costs.measured({ request: unbound, work: () => 'done' })).toBe('done')
    expect(costs.isCounted({ request: unbound })).toBe(false)
    expect(costs.waitMs({ request: unbound })).toBe(0)
  })
})
