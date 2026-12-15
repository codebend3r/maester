import { LOCKED_LIBRARY_SHARED_COPY } from '@raven/ui/headless'

export const LOCKED_LIBRARY_COPY = {
  ...LOCKED_LIBRARY_SHARED_COPY,
  isLocked: 'This library is locked',
  unlock: 'Unlock with PIN',
  unlockAtHome:
    "A PIN unlock holds only on a server's own page. Open this server's address to unlock it there.",
} as const
