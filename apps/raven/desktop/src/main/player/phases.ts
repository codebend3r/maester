/**
 * Where a title is in its life: `stalled` once a server title ran its stall budget out, which
 * is idle but for the load it ended; `dead` once mpv stopped for good.
 */
export const PLAYER_PHASES = {
  idle: 'idle',
  stalled: 'stalled',
  loading: 'loading',
  loaded: 'loaded',
  dead: 'dead',
} as const

// The phases in which the page shows a title.
export type ShowingPhase = typeof PLAYER_PHASES.loading | typeof PLAYER_PHASES.loaded
