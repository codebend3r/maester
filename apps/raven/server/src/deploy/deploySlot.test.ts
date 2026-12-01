import { describe, expect, it } from 'vitest'
import { DEPLOY_SLOTS, markedBySlot, readDeploySlot } from '@/deploy/deploySlot'

const SECRET = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQ'

describe('readDeploySlot', () => {
  it('reads blue and green, trimmed', () => {
    expect(readDeploySlot(' blue ')).toBe(DEPLOY_SLOTS.blue)
    expect(readDeploySlot('green')).toBe(DEPLOY_SLOTS.green)
  })

  it('reads anything else as no slot', () => {
    expect(readDeploySlot(undefined)).toBeNull()
    expect(readDeploySlot('')).toBeNull()
    expect(readDeploySlot('red')).toBeNull()
  })
})

describe('markedBySlot', () => {
  it("puts the slot's mark first and keeps the length", () => {
    const blue = markedBySlot({ secret: SECRET, slot: DEPLOY_SLOTS.blue })
    const green = markedBySlot({ secret: SECRET, slot: DEPLOY_SLOTS.green })
    expect(blue).toBe(`B${SECRET.slice(1)}`)
    expect(green).toBe(`G${SECRET.slice(1)}`)
    expect(blue).toHaveLength(SECRET.length)
  })

  it('leaves the secret as it is with no slot', () => {
    expect(markedBySlot({ secret: SECRET, slot: null })).toBe(SECRET)
  })
})
