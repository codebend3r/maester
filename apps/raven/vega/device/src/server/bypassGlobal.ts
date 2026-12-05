/**
 * The global a test build's entry sets to a server that takes no sign-in (a local Raven with
 * accounts off, such as the fixture), before the app's modules load. `scripts/writeEntry.ts`
 * writes it from `RAVEN_VEGA_BYPASS_ORIGIN`.
 */
export const BYPASS_GLOBAL = 'RAVEN_BYPASS_ORIGIN'

// The environment variable a test build names its server in.
export const BYPASS_ENV = 'RAVEN_VEGA_BYPASS_ORIGIN'
