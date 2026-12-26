import { describe, expect, it } from 'bun:test'

import { nextStreamOf } from '@/layouts/streamsKit'

const WAS = ['one', 'two', 'three'] as const

describe('nextStreamOf', () => {
  it('sends the remote to the stream that moves into the place of the one that ended', () => {
    expect(nextStreamOf({ was: WAS, now: ['one', 'three'], lost: 'two' })).toBe('three')
  })

  it('sends it to the one before when the last ended', () => {
    expect(nextStreamOf({ was: WAS, now: ['one', 'two'], lost: 'three' })).toBe('two')
  })

  it('passes over streams that ended with it', () => {
    expect(nextStreamOf({ was: WAS, now: ['one'], lost: 'two' })).toBe('one')
  })

  it('takes one started since when every other ended, and none when none is left', () => {
    expect(nextStreamOf({ was: WAS, now: ['four'], lost: 'two' })).toBe('four')
    expect(nextStreamOf({ was: WAS, now: [], lost: 'two' })).toBeNull()
  })
})
