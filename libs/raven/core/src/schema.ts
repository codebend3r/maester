/**
 * Guards built from smaller guards. Each API shape is written once, as a
 * guard, and its type is read off it with `Infer`, so a field added to one
 * cannot be missing from the other.
 */

import { isRecord } from '@shared/http'

// Says whether an `unknown` is a `T`; what every network boundary narrows with.
export type Guard<T> = (value: unknown) => value is T

// The type a guard narrows to.
export type Infer<G> = G extends Guard<infer T> ? T : never

// An object's fields, each with the guard its value must pass.
export type Shape = Record<string, Guard<unknown>>

// A guard `optional` made: its field may be left out of the object altogether.
export type OptionalGuard<T> = Guard<T | undefined> & { readonly isOptional: true }

// The fields of `S` an `optional` guard checks.
type OptionalKeys<S extends Shape> = {
  [K in keyof S]: S[K] extends { readonly isOptional: true } ? K : never
}[keyof S]

// An intersection as one object type, so an editor shows its fields instead of an alias.
type Flatten<T> = { [K in keyof T]: T[K] } & {}

// The object a shape describes: a field of an `optional` guard may be missing, every other is there.
export type ObjectOf<S extends Shape> = Flatten<
  { [K in Exclude<keyof S, OptionalKeys<S>>]: Infer<S[K]> } & {
    [K in OptionalKeys<S>]?: Infer<S[K]>
  }
>

// A guard for an object, with its shape kept so another can extend it: `{ ...isA.shape, b }`.
export type ObjectGuard<S extends Shape> = Guard<ObjectOf<S>> & {
  readonly shape: S
}

// A guard for one of a fixed set of values, with the values kept for a menu or a loop.
export type OneOfGuard<T extends readonly Literal[]> = Guard<T[number]> & {
  readonly values: Readonly<T>
}

type Literal = string | number | boolean

export { isRecord }

/**
 * How each guard that holds a `defaulted` field, at any depth, fills in what an older server
 * left out. A guard with none has no entry, so `decode` hands its value back untouched.
 */
const DECODERS = new WeakMap<Guard<unknown>, (value: unknown) => unknown>()

type DecodeProps = { guard: Guard<unknown>; value: unknown }

/**
 * `value` with every field an older server left out filled in with its `defaulted` fallback,
 * at any depth `guard` describes; the very same value where there is nothing to fill. What a
 * boundary does to an answer before it guards it, so past the boundary every such field is there.
 */
export const decode = ({ guard, value }: DecodeProps): unknown => {
  const decoder = DECODERS.get(guard)
  return decoder === undefined ? value : decoder(value)
}

type DecodedProps<T> = { guard: Guard<T>; value: unknown }

// `value` filled in by `decode`, once `guard` passes it; null when it does not.
export const decoded = <T>({ guard, value }: DecodedProps<T>): T | null => {
  const filled = decode({ guard, value })
  return guard(filled) ? filled : null
}

type KeepDecoderProps<G> = {
  guard: G
  // The guards `guard` is built from: it decodes when any of them does.
  parts: readonly Guard<unknown>[]
  decoder: (value: unknown) => unknown
}

// `guard`, with `decoder` kept for it when any of its parts fills something in.
const keepDecoder = <G extends Guard<unknown>>({
  guard,
  parts,
  decoder,
}: KeepDecoderProps<G>): G => {
  if (parts.some((part) => DECODERS.has(part))) DECODERS.set(guard, decoder)
  return guard
}

type FillFieldsProps = { shape: Shape; value: Record<string, unknown> }

// `value` with each of `shape`'s fields decoded, or the very same object where none changes.
const fillFields = ({ shape, value }: FillFieldsProps): Record<string, unknown> => {
  const changed = Object.entries(shape).flatMap(([key, guard]) => {
    const before = value[key]
    const after = decode({ guard, value: before })
    return after === before ? [] : [[key, after] as const]
  })
  return changed.length === 0 ? value : { ...value, ...Object.fromEntries(changed) }
}

export const isString = (value: unknown): value is string => typeof value === 'string'

export const isNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value)

export const isBoolean = (value: unknown): value is boolean => typeof value === 'boolean'

type OrElseProps<T> = {
  guard: Guard<T>
  // What it answers for anything the guard refuses.
  fallback: T
}

/**
 * A reader for a value from outside, such as a path's segment: the value itself when `guard`
 * passes it, else `fallback`.
 */
export const orElse =
  <T>({ guard, fallback }: OrElseProps<T>) =>
  (value: unknown): T =>
    guard(value) ? value : fallback

// Exactly one of `values`; the union of them is the type.
export const oneOf = <const T extends readonly Literal[]>(values: T): OneOfGuard<T> =>
  Object.assign((value: unknown): value is T[number] => values.some((known) => known === value), {
    values,
  })

export const nullable = <T>(guard: Guard<T>): Guard<T | null> =>
  keepDecoder({
    guard: (value: unknown): value is T | null => value === null || guard(value),
    parts: [guard],
    decoder: (value) => (value === null ? null : decode({ guard, value })),
  })

// Exactly `value`: the tag of one variant of a union.
export const literal = <const T extends Literal>(value: T): OneOfGuard<readonly [T]> =>
  oneOf([value])

// A value `guard` accepts, or none at all: a field the server may leave out, which stays out past the boundary.
export const optional = <T>(guard: Guard<T>): OptionalGuard<T> =>
  Object.assign(
    keepDecoder({
      guard: (value: unknown): value is T | undefined => value === undefined || guard(value),
      parts: [guard],
      decoder: (value) => (value === undefined ? undefined : decode({ guard, value })),
    }),
    { isOptional: true as const },
  )

type DefaultedProps<T> = {
  guard: Guard<T>
  // What the field reads as where an older server left it out.
  fallback: T
}

/**
 * A field an older server may leave out, which then reads as `fallback`. The guard itself wants
 * the field there: `decode` fills it in at the boundary, so the type past it has no gap.
 */
export const defaulted = <T>({ guard, fallback }: DefaultedProps<T>): Guard<T> => {
  const isDefaulted = (value: unknown): value is T => guard(value)
  DECODERS.set(isDefaulted, (value) => (value === undefined ? fallback : decode({ guard, value })))
  return isDefaulted
}

type WholeNumberInProps = {
  min: number
  // Left out, any whole number a double holds exactly.
  max?: number
}

// A whole number from `min` to `max`, both included, that a double holds exactly.
export const wholeNumberIn =
  ({ min, max = Number.MAX_SAFE_INTEGER }: WholeNumberInProps): Guard<number> =>
  (value): value is number =>
    isNumber(value) && Number.isSafeInteger(value) && value >= min && value <= max

// A list whose every entry passes `guard`.
export const listOf = <T>(guard: Guard<T>): Guard<T[]> =>
  keepDecoder({
    guard: (value: unknown): value is T[] => Array.isArray(value) && value.every(guard),
    parts: [guard],
    decoder: (value) =>
      Array.isArray(value) ? value.map((entry: unknown) => decode({ guard, value: entry })) : value,
  })

export const isStringArray = listOf(isString)

// A string `pattern` matches: an id, a token or a name of a fixed form. `pattern` must not be global, which would keep a `lastIndex` between calls.
export const matching =
  (pattern: RegExp): Guard<string> =>
  (value): value is string =>
    isString(value) && pattern.test(value)

// Whatever passes any of `guards`.
export const union = <const G extends readonly Guard<unknown>[]>(
  ...guards: G
): Guard<Infer<G[number]>> =>
  keepDecoder({
    guard: (value: unknown): value is Infer<G[number]> => guards.some((guard) => guard(value)),
    parts: guards,
    decoder: (value) => {
      const match = guards.find((guard) => guard(decode({ guard, value })))
      return match === undefined ? value : decode({ guard: match, value })
    },
  })

// An object with every field of `shape`; fields it does not know are let through.
export const object = <S extends Shape>(shape: S): ObjectGuard<S> =>
  Object.assign(
    keepDecoder({
      guard: (value: unknown): value is ObjectOf<S> =>
        isRecord(value) && Object.entries(shape).every(([key, guard]) => guard(value[key])),
      parts: Object.values(shape),
      decoder: (value) => (isRecord(value) ? fillFields({ shape, value }) : value),
    }),
    { shape },
  )

// Each variant's own fields, by the value its tag takes.
type Variants = Record<string, Shape>

// The union `tagged` checks: each variant's fields, with `D` set to its key.
type TaggedOf<D extends string, V extends Variants> = {
  [K in keyof V & string]: Flatten<{ [P in D]: K } & ObjectOf<V[K]>>
}[keyof V & string]

type TaggedProps<D extends string, V extends Variants> = { tag: D; variants: V }

/**
 * A discriminated union written as a map from each tag to its variant's fields:
 * `tagged({ tag: 'type', variants: { [KINDS.a]: { id: isNumber }, [KINDS.b]: {} } })`. A value
 * passes when its `tag` names a variant and it has that variant's fields.
 */
export const tagged = <const D extends string, const V extends Variants>({
  tag,
  variants,
}: TaggedProps<D, V>): Guard<TaggedOf<D, V>> => {
  // The fields of the variant `value` names, or null for anything that names none.
  const shapeOf = (value: Record<string, unknown>): Shape | null => {
    const kind = value[tag]
    return isString(kind) && Object.hasOwn(variants, kind) ? (variants[kind] ?? null) : null
  }
  return keepDecoder({
    guard: (value: unknown): value is TaggedOf<D, V> => {
      if (!isRecord(value)) return false
      const shape = shapeOf(value)
      return shape !== null && Object.entries(shape).every(([key, guard]) => guard(value[key]))
    },
    parts: Object.values(variants).flatMap((shape) => Object.values(shape)),
    decoder: (value) => {
      if (!isRecord(value)) return value
      const shape = shapeOf(value)
      return shape === null ? value : fillFields({ shape, value })
    },
  })
}

// One of the field names of `shape`.
export const keyOf =
  <S extends Shape>(shape: S): Guard<keyof S & string> =>
  (value): value is keyof S & string =>
    isString(value) && Object.hasOwn(shape, value)

/**
 * A change to an object of `shape`: any of its fields, each one valid, and
 * nothing it does not know. What a body that edits part of something is.
 */
export const exactPartial =
  <S extends Shape>(shape: S): Guard<{ [K in keyof S]?: Infer<S[K]> }> =>
  (value): value is { [K in keyof S]?: Infer<S[K]> } =>
    isRecord(value) &&
    Object.entries(value).every(([key, field]) => Object.hasOwn(shape, key) && shape[key](field))
