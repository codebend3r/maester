import { describe, expect, it } from 'bun:test'
import { joinedOrNull } from '@/joined'

describe('joinedOrNull', () => {
  it('joins the parts that say something, and is null when none does', () => {
    expect(joinedOrNull({ parts: ['A', null, '', 'B'], separator: ' · ' })).toBe('A · B')
    expect(joinedOrNull({ parts: [null, ''], separator: ' · ' })).toBeNull()
  })
})
