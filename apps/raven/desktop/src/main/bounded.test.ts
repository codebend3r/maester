import { describe, expect, it } from 'bun:test'
import { whenEnded } from '@/main/bounded'

describe('whenEnded', () => {
  it('runs once when the lifetime ends, and at once for one already over', () => {
    const ending = new AbortController()
    const ran = { count: 0 }
    whenEnded({ lifetime: ending.signal, run: () => (ran.count += 1) })
    expect(ran.count).toBe(0)
    ending.abort()
    ending.abort()
    expect(ran.count).toBe(1)
    whenEnded({ lifetime: ending.signal, run: () => (ran.count += 1) })
    expect(ran.count).toBe(2)
  })
})
