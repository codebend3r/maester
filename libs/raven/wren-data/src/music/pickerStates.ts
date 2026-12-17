import type { QueryStatus } from '@tanstack/react-query'

// Where an owner's picker is, by the status of the query that finds its options: still looking, not found, or found.
export const PICKER_STATES = {
  loading: 'pending',
  failed: 'error',
  ready: 'success',
} as const satisfies Record<string, QueryStatus>

export type PickerState = (typeof PICKER_STATES)[keyof typeof PICKER_STATES]
