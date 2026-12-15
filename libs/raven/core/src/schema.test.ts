import { describe, expect, it } from 'bun:test'
import {
  type Infer,
  decode,
  decoded,
  defaulted,
  exactPartial,
  isNumber,
  isString,
  keyOf,
  literal,
  listOf,
  matching,
  nullable,
  object,
  orElse,
  oneOf,
  optional,
  tagged,
  union,
  wholeNumberIn,
} from '@/schema'

describe('matching', () => {
  const isDigits = matching(/^\d+$/)

  it('takes a string the pattern matches, and nothing else', () => {
    expect(isDigits('603')).toBe(true)
    expect(isDigits('tv:603')).toBe(false)
    expect(isDigits(603)).toBe(false)
    expect(isDigits(null)).toBe(false)
  })
})

describe('oneOf', () => {
  const isSize = oneOf(['small', 'large', 3])

  it('takes exactly one of its values, and keeps them', () => {
    expect(isSize('small')).toBe(true)
    expect(isSize(3)).toBe(true)
    expect(isSize('medium')).toBe(false)
    expect(isSize('3')).toBe(false)
    expect(isSize.values).toEqual(['small', 'large', 3])
  })
})

describe('orElse', () => {
  const sizeOf = orElse({ guard: oneOf(['small', 'large']), fallback: 'small' })

  it('reads a value its guard passes as itself, and anything else as the fallback', () => {
    expect(sizeOf('large')).toBe('large')
    expect(sizeOf('medium')).toBe('small')
    expect(sizeOf(undefined)).toBe('small')
    expect(sizeOf(['large'])).toBe('small')
  })
})

describe('nullable and listOf', () => {
  it('lets null through, and checks every entry of a list', () => {
    expect(nullable(isString)(null)).toBe(true)
    expect(nullable(isString)(undefined)).toBe(false)
    expect(listOf(isNumber)([1, 2])).toBe(true)
    expect(listOf(isNumber)([1, '2'])).toBe(false)
    expect(listOf(isNumber)({ 0: 1 })).toBe(false)
  })
})

describe('optional', () => {
  it('lets a field be left out, but checks it when it is there', () => {
    const isTagged = object({ tag: optional(nullable(isString)) })
    expect(isTagged({})).toBe(true)
    expect(isTagged({ tag: null })).toBe(true)
    expect(isTagged({ tag: 'new' })).toBe(true)
    expect(isTagged({ tag: 4 })).toBe(false)
  })
})

describe('object', () => {
  const isPoint = object({ x: isNumber, y: isNumber })

  it('needs every field, and lets fields it does not know through', () => {
    expect(isPoint({ x: 1, y: 2 })).toBe(true)
    expect(isPoint({ x: 1, y: 2, label: 'a' })).toBe(true)
    expect(isPoint({ x: 1 })).toBe(false)
    expect(isPoint([1, 2])).toBe(false)
    expect(isPoint(null)).toBe(false)
  })

  it('keeps its shape, so another object can extend it', () => {
    const isNamedPoint = object({ ...isPoint.shape, name: isString })
    const point: Infer<typeof isNamedPoint> = { x: 1, y: 2, name: 'origin' }
    expect(isNamedPoint(point)).toBe(true)
    expect(isNamedPoint({ x: 1, y: 2 })).toBe(false)
  })
})

describe('union', () => {
  const isChoice = union(
    object({ source: oneOf(['tmdb']), ref: isString }),
    object({ source: oneOf(['local']) }),
  )

  it('takes whatever passes one of its guards', () => {
    expect(isChoice({ source: 'tmdb', ref: '/a.jpg' })).toBe(true)
    expect(isChoice({ source: 'local' })).toBe(true)
    expect(isChoice({ source: 'tmdb' })).toBe(false)
    expect(isChoice({ source: 'web' })).toBe(false)
  })
})

describe('keyOf and exactPartial', () => {
  const shape = { title: isString, year: nullable(isNumber) }

  it('names a field of the shape and nothing inherited', () => {
    expect(keyOf(shape)('title')).toBe(true)
    expect(keyOf(shape)('colour')).toBe(false)
    expect(keyOf(shape)('toString')).toBe(false)
  })

  it('takes some of the fields, each valid, and nothing else', () => {
    const isChange = exactPartial(shape)
    expect(isChange({})).toBe(true)
    expect(isChange({ year: null })).toBe(true)
    expect(isChange({ title: 'Heat', year: 1995 })).toBe(true)
    expect(isChange({ title: 7 })).toBe(false)
    expect(isChange({ title: 'Heat', colour: 'red' })).toBe(false)
    expect(isChange({ toString: 'x' })).toBe(false)
    expect(isChange('Heat')).toBe(false)
  })
})

describe('literal', () => {
  it('takes exactly its value and keeps it for a menu', () => {
    const isDone = literal('done')
    expect(isDone('done')).toBeTrue()
    expect(isDone('Done')).toBeFalse()
    expect(isDone.values).toEqual(['done'])
  })
})

describe('wholeNumberIn', () => {
  it('takes a whole number between its bounds, both included', () => {
    const isPercent = wholeNumberIn({ min: 1, max: 100 })
    expect([1, 50, 100].every(isPercent)).toBeTrue()
    expect([0, 101, 1.5, Number.NaN, '7'].some(isPercent)).toBeFalse()
  })

  it('stops at the largest whole number a double holds exactly when no top is named', () => {
    const isId = wholeNumberIn({ min: 1 })
    expect(isId(Number.MAX_SAFE_INTEGER)).toBeTrue()
    expect(isId(Number.MAX_SAFE_INTEGER + 1)).toBeFalse()
  })
})

describe('tagged', () => {
  const SHAPES = { circle: 'circle', square: 'square' } as const
  const isShape = tagged({
    tag: 'kind',
    variants: { [SHAPES.circle]: { radius: isNumber }, [SHAPES.square]: { side: isNumber } },
  })

  it('checks the fields of the variant its tag names', () => {
    expect(isShape({ kind: SHAPES.circle, radius: 2 })).toBeTrue()
    expect(isShape({ kind: SHAPES.square, side: 3 })).toBeTrue()
    expect(isShape({ kind: SHAPES.circle, side: 3 })).toBeFalse()
  })

  it('refuses an unknown tag, a missing tag and a tag inherited from the prototype', () => {
    expect(isShape({ kind: 'triangle' })).toBeFalse() // a tag no variant names
    expect(isShape({ radius: 2 })).toBeFalse()
    expect(isShape({ kind: 'toString' })).toBeFalse() // a key every object inherits
    expect(isShape(SHAPES.circle)).toBeFalse()
  })
})

describe('defaulted and decode', () => {
  const isAlbum = object({ title: isString, plays: defaulted({ guard: isNumber, fallback: 0 }) })
  const isShelf = object({ albums: listOf(isAlbum), top: nullable(isAlbum) })

  it('wants the field there, and fills in what an older server left out at any depth', () => {
    expect(isAlbum({ title: 'Blue' })).toBe(false)
    expect(decode({ guard: isAlbum, value: { title: 'Blue' } })).toEqual({
      title: 'Blue',
      plays: 0,
    })
    expect(
      decoded({ guard: isShelf, value: { albums: [{ title: 'Blue' }], top: { title: 'Red' } } }),
    ).toEqual({ albums: [{ title: 'Blue', plays: 0 }], top: { title: 'Red', plays: 0 } })
  })

  it('hands back the very same value where nothing is missing, or nothing could be', () => {
    const whole = { title: 'Blue', plays: 3 }
    expect(decode({ guard: isAlbum, value: whole })).toBe(whole)
    const plain = { name: 'x' }
    expect(decode({ guard: object({ name: isString }), value: plain })).toBe(plain)
  })

  it('answers null for what still fails once filled in', () => {
    expect(decoded({ guard: isAlbum, value: { plays: 2 } })).toBeNull()
  })

  it('fills in the variant a union or a tag names', () => {
    const isEither = union(isAlbum, object({ name: isString }))
    expect(decode({ guard: isEither, value: { title: 'Blue' } })).toEqual({
      title: 'Blue',
      plays: 0,
    })
    const isTagged = tagged({ tag: 'kind', variants: { album: isAlbum.shape, other: {} } })
    expect(decode({ guard: isTagged, value: { kind: 'album', title: 'Blue' } })).toEqual({
      kind: 'album',
      title: 'Blue',
      plays: 0,
    })
  })
})
