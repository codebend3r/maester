import { type Guard, decoded } from '@raven/core'

type ParseJsonAsProps<T> = { json: string; guard: Guard<T> }

// A JSON column's value as `guard` reads it; null when it no longer parses, or no longer passes.
export const parseJsonAs = <T>({ json, guard }: ParseJsonAsProps<T>): T | null => {
  try {
    return decoded({ guard, value: JSON.parse(json) })
  } catch {
    return null
  }
}
