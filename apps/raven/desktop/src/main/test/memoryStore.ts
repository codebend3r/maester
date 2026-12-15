import type { JsonStore } from '@/main/stateStore'

// A store held in memory that never writes a file, and tells its subscribers of each change.
export const memoryStore = <T>(initial: T): JsonStore<T> => {
  const held = { value: initial }
  const listeners = new Set<(value: T) => void>()
  return {
    read: () => held.value,
    update: (apply) => {
      const next = apply(held.value)
      if (next === held.value) return
      held.value = next
      Array.from(listeners).forEach((listener) => listener(next))
    },
    flush: async () => undefined,
    isDirty: () => false,
    subscribe: (listener) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
  }
}
