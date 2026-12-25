import { isRecord, isString } from '@raven/core'

// The `code` of the Node system errors Raven tells apart.
export const ERROR_CODES = {
  eacces: 'EACCES',
  emfile: 'EMFILE',
  enoent: 'ENOENT',
  enospc: 'ENOSPC',
  enotdir: 'ENOTDIR',
  eperm: 'EPERM',
  erofs: 'EROFS',
} as const

// The `name` of the errors Raven tells apart by it: `AbortSignal.timeout` aborts with a `TimeoutError`.
export const ERROR_NAMES = { timeoutError: 'TimeoutError' } as const

// A Node system error's `code`, such as `ENOENT`, or null for anything else thrown.
export const errorCode = (error: unknown): string | null =>
  isRecord(error) && isString(error.code) ? error.code : null
