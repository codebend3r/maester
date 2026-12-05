import type { QueryStatus } from '@tanstack/react-query'

// TanStack Query's three states of an answer, as a screen picks its view by them.
export const QUERY_STATUSES = {
  pending: 'pending',
  error: 'error',
  success: 'success',
} as const satisfies Record<QueryStatus, QueryStatus>
