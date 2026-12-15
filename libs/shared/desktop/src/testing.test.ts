import { describe, expect, it } from 'bun:test'
import { fakeTimers } from '@/testing'

describe('fakeTimers', () => {
  it('runs what is pending only when fired, and never what was cleared', () => {
    const { timers, fire, pending, delays } = fakeTimers()
    const ran: string[] = []
    timers.set({ run: () => ran.push('first'), ms: 100 })
    const cleared = timers.set({ run: () => ran.push('cleared'), ms: 200 })
    timers.clear(cleared)
    expect(ran).toEqual([])
    expect([...pending.values()].map(({ ms }) => ms)).toEqual([100])
    fire()
    expect(ran).toEqual(['first'])
    expect(pending.size).toBe(0)
    expect(delays).toEqual([100, 200])
  })
})
