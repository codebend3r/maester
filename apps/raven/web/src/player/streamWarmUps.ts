import { warmLedgerFor } from '@raven/core'

// The browser's warm-ups of a converted stream, which the player's first request for the same claims.
export const streamWarmUps = warmLedgerFor({ now: () => Date.now() })
