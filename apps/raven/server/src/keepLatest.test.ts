import { describe, expect, it } from 'vitest'
import { keepLatest } from '@/keepLatest'

describe('keepLatest', () => {
  it('drops the entry kept longest ago once there are more than it may keep', () => {
    const kept = new Map<string, number>()
    ;['a', 'b', 'c'].forEach((key, value) => keepLatest({ kept, key, value, most: 2 }))
    expect([...kept]).toEqual([
      ['b', 1],
      ['c', 2],
    ])
  })

  it('makes a key kept again the latest, dropping nothing for it', () => {
    const kept = new Map([
      ['a', 0],
      ['b', 1],
    ])
    keepLatest({ kept, key: 'a', value: 5, most: 2 })
    expect([...kept]).toEqual([
      ['b', 1],
      ['a', 5],
    ])
  })
})
