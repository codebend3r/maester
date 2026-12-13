import { describe, expect, it } from 'vitest'
import { RANGE_OUTCOMES, parseRange, rangeAsked, validatorsOf } from '@/media/range'

describe('parseRange', () => {
  const size = 1000

  it.each([
    ['bytes=0-99', { start: 0, end: 99 }],
    ['bytes=500-', { start: 500, end: 999 }],
    ['bytes=900-5000', { start: 900, end: 999 }],
    ['bytes=-100', { start: 900, end: 999 }],
    ['bytes=-5000', { start: 0, end: 999 }],
    ['bytes=0-0,10-20', { start: 0, end: 0 }],
  ])('reads %s', (header, expected) => {
    expect(parseRange({ header, size })).toEqual(expected)
  })

  it.each(['bytes=1000-', 'bytes=50-10', 'bytes=-0'])('refuses %s', (header) => {
    expect(parseRange({ header, size })).toBe(RANGE_OUTCOMES.unsatisfiable)
  })

  it.each([undefined, '', 'items=0-10', 'bytes=-'])('serves everything for %s', (header) => {
    expect(parseRange({ header, size })).toBeNull()
  })
})

describe('validatorsOf', () => {
  it('names a file by its size and when it changed, the same each time', () => {
    const validators = validatorsOf({ size: 4096, mtimeMs: 1_700_000_000_123.5 })
    expect(validators).toEqual(validatorsOf({ size: 4096, mtimeMs: 1_700_000_000_123.5 }))
    expect(validators.etag).toMatch(/^"[0-9a-f]+-[0-9a-f]+"$/)
    expect(validators.lastModified).toBe('Tue, 14 Nov 2023 22:13:20 GMT')
  })

  it('tells two versions of a file apart', () => {
    expect(validatorsOf({ size: 10, mtimeMs: 1 }).etag).not.toBe(
      validatorsOf({ size: 10, mtimeMs: 2 }).etag,
    )
  })
})

describe('rangeAsked', () => {
  const validators = validatorsOf({ size: 1000, mtimeMs: 1_700_000_000_000 })

  it('honours a range with no If-Range', () => {
    expect(rangeAsked({ range: 'bytes=10-', ifRange: undefined, validators })).toBe('bytes=10-')
  })

  it.each([validators.etag, validators.lastModified])(
    'honours a range whose If-Range names the file on disk (%s)',
    (ifRange) => {
      expect(rangeAsked({ range: 'bytes=10-', ifRange, validators })).toBe('bytes=10-')
    },
  )

  it('serves the whole file when If-Range names another version', () => {
    expect(rangeAsked({ range: 'bytes=10-', ifRange: '"old-1"', validators })).toBeUndefined()
  })
})
