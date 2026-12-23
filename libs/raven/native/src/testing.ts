/**
 * What the apps' tests build their fake servers from: the answers a fetch gets, and media and
 * titles as the server lists them. Nothing here is bundled into an app; only tests import it.
 */
export { COOKIE_CHANGES } from '@/servers/cookieJar'
export {
  type Answer,
  type HeardRequest,
  NOT_FOUND,
  STATUSES,
  pathWithId,
  responseOf,
} from '@/test/fixtureFetch'
export { fakeDeviceSignInServer } from '@/test/deviceSignInServer'
export { mediaItemFor, summaryFor } from '@/test/mediaItem'
export { fakePasswordResetServer } from '@/test/passwordResetServer'
export { healthOf } from '@/test/serverHealth'
