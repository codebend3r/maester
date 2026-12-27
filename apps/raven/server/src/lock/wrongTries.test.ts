import { describe, expect, it } from 'vitest'
import { NOTHING_TRIED, WrongTries } from '@/lock/wrongTries'

const WAIT_MS = 1_000

// Tries that share one store and one clock, as two instances of a release share a database.
const shared = () => {
  const state = { tried: NOTHING_TRIED, now: 5_000 }
  const store = {
    read: () => state.tried,
    write: (tried: typeof NOTHING_TRIED) => {
      state.tried = tried
    },
  }
  const make = () => new WrongTries({ tries: 3, waitMs: WAIT_MS, now: () => state.now, store })
  return { state, make }
}

describe('WrongTries', () => {
  it('waits once the wrong tries allowed are used up, then starts over', () => {
    const { state, make } = shared()
    const tries = make()
    expect([tries.fail(), tries.fail()]).toEqual([false, false])
    expect(tries.left).toBe(1)
    expect(tries.fail()).toBe(true)
    expect(tries.isWaiting).toBe(true)
    expect(tries.left).toBe(0)
    expect(tries.pausedUntil).toBe(6_000)
    state.now = 6_000
    expect(tries.isWaiting).toBe(false)
    expect(tries.left).toBe(3)
  })

  it('starts the count over on a right guess', () => {
    const tries = shared().make()
    tries.fail()
    tries.succeed()
    expect(tries.left).toBe(3)
  })

  it('counts on from what is stored, so a restart hands out no fresh tries and lifts no pause', () => {
    const { make } = shared()
    make().fail()
    make().fail()
    expect(make().left).toBe(1)
    make().fail()
    expect(make().isWaiting).toBe(true)
  })

  it('never waits longer than it would set, when the clock was put back', () => {
    const { state, make } = shared()
    state.tried = { failed: 0, waitUntil: state.now + WAIT_MS + 1 }
    expect(make().isWaiting).toBe(false)
    expect(make().left).toBe(3)
  })

  it('counts in memory when given no store', () => {
    const tries = new WrongTries({ tries: 2, waitMs: WAIT_MS })
    tries.fail()
    expect(tries.left).toBe(1)
    expect(new WrongTries({ tries: 2, waitMs: WAIT_MS }).left).toBe(2)
  })
})
