import { describe, expect, test } from 'bun:test'
import { createGuard } from '@/main/player/serviceKit'

describe('createGuard', () => {
  test('a hold is current until the generation moves on', () => {
    const counter = { generation: 0 }
    const guard = createGuard({ generation: () => counter.generation })
    const isCurrent = guard()
    expect(isCurrent()).toBe(true)
    counter.generation += 1
    expect(isCurrent()).toBe(false)
  })

  test('a hold taken after the move is current, and stays so while nothing moves', () => {
    const counter = { generation: 3 }
    const guard = createGuard({ generation: () => counter.generation })
    const before = guard()
    counter.generation += 1
    const after = guard()
    expect(before()).toBe(false)
    expect(after()).toBe(true)
    expect(after()).toBe(true)
  })
})
