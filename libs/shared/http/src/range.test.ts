import { describe, expect, it } from 'bun:test'
import { RANGE_KINDS, parseRange } from '@/range'

describe('parseRange', () => {
  const size = 1000

  it.each([
    ['bytes=0-', 0, 999],
    ['bytes=0-99', 0, 99],
    ['bytes=0-0', 0, 0],
    ['bytes=999-999', 999, 999],
    ['bytes=500-', 500, 999],
    ['bytes=900-5000', 900, 999],
    ['bytes=-1', 999, 999],
    ['bytes=-100', 900, 999],
    ['bytes=-1000', 0, 999],
    ['bytes=-5000', 0, 999],
    [' bytes=10-20 ', 10, 20],
  ])('reads %p', (header, start, end) => {
    expect(parseRange({ header, size })).toEqual({ kind: RANGE_KINDS.range, start, end })
  })

  it.each([
    ['bytes=0-0,10-20', 0, 0],
    ['bytes=0-1, 5-6', 0, 1],
    ['bytes=0-,-5', 0, 999],
  ])('honours only the first range of %p', (header, start, end) => {
    expect(parseRange({ header, size })).toEqual({ kind: RANGE_KINDS.range, start, end })
  })

  it.each([
    'bytes=1000-',
    'bytes=1000-1500',
    'bytes=99999999999999999999-',
    'bytes=50-10',
    'bytes=200-100',
    'bytes=-0',
  ])('refuses %p', (header) => {
    expect(parseRange({ header, size })).toEqual({ kind: RANGE_KINDS.unsatisfiable })
  })

  it.each(['bytes=0-', 'bytes=-500'])('refuses %p of an empty file', (header) => {
    expect(parseRange({ header, size: 0 })).toEqual({ kind: RANGE_KINDS.unsatisfiable })
  })

  it.each([
    undefined,
    null,
    '',
    'items=0-10',
    'bytes=-',
    'bytes=',
    'bytes=abc',
    'bytes=a-b',
    'bytes=-a',
    'bytes=1.5-2',
    'bytes=+1-2',
    'bytes=0x10-0x20',
    'bytes 0-1',
    'bytes0-1',
    '0-1',
    'BYTES=0-1',
  ])('serves the whole file for %p', (header) => {
    expect(parseRange({ header, size })).toEqual({ kind: RANGE_KINDS.whole })
  })
})
