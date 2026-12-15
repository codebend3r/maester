import { describe, expect, it } from 'bun:test'
import { messageOf } from '@/errors'

describe('messageOf', () => {
  it('reads an error by its message', () => {
    expect(messageOf(new Error('disk full'))).toBe('disk full')
  })

  it('turns anything else thrown into text', () => {
    expect(messageOf('nope')).toBe('nope')
    expect(messageOf(42)).toBe('42')
  })
})
