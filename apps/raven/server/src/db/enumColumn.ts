type EnumColumnProps<T> = {
  value: unknown
  guard: (value: unknown) => value is T
  // What a value this release does not know reads as.
  unknownAs: T
}

/**
 * A column that holds one of a set of values, read as that value. A value
 * this release does not know was written by a newer one sharing the database
 * while this one drains, so it reads as `unknownAs` instead of failing the
 * request.
 */
export const enumColumn = <T>({ value, guard, unknownAs }: EnumColumnProps<T>): T =>
  guard(value) ? value : unknownAs
