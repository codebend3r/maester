/**
 * What the suite's Electron apps share in their main process: the loopback web host that serves
 * a web app's build and passes `/api` on to its server, the guards that keep the window on that
 * page, where the window opens, the test hooks, and the errors and timers they are built on. The
 * Forge configs' pieces are `@shared/desktop/build`, kept apart so a main bundle never takes in
 * Forge, and the tests' fake timers are `@shared/desktop/testing`.
 */
export { ELECTRON_EVENTS } from '@/electronEvents'
export {
  ERROR_CODES,
  errorCodeOf,
  errorText,
  isFsError,
  isMissingFile,
  isPortTaken,
} from '@/errors'
export { type PageGuards, pageGuards, secureContents } from '@/security'
export { type HookEnv, hookOf, serverOriginFrom } from '@/testHooks'
export { type Timers, createNodeTimers } from '@/timers'
export {
  ALLOWED_METHODS,
  type Handler,
  type InlineHashes,
  LOOPBACK_ADDRESSES,
  type PolicySources,
  type ReachNotes,
  contentSecurityPolicy,
  createWebHostHandler,
  inlineHashesOf,
  listenWebHost,
  webRootFor,
} from '@/webHost'
export {
  type Rect,
  type SavedBounds,
  type WindowSize,
  centredIn,
  isSavedBounds,
  placeWindow,
} from '@/windowPlacement'
