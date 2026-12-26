import { describe, expect, it } from 'bun:test'

import { streamsLabelOf } from '@/layouts/streamingKit'

describe('streamsLabelOf', () => {
  it('says how many people are streaming, and nothing of it while nobody is', () => {
    expect(streamsLabelOf({ label: 'More', people: 3 })).toBe('More, 3 people streaming')
    expect(streamsLabelOf({ label: 'More', people: 1 })).toBe('More, 1 person streaming')
    expect(streamsLabelOf({ label: 'More', people: 0 })).toBe('More')
  })
})
