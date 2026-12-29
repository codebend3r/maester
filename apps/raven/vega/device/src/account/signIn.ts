import { accountSignInFor } from '@raven/native/account'
import { LINK_SITES } from '@raven/ui/deviceSignIn'

import { useAccountSession } from '@/account/session'
import { RAVEN_SERVER } from '@/server/ravenServer'

/**
 * Signing in to Raven on Fire TV: either way leaves a session in `useAccountSession`, which is all
 * it takes for the app to leave sign-in.
 */
export const useSignIn = accountSignInFor({
  account: useAccountSession,
  origin: RAVEN_SERVER.origin,
  site: LINK_SITES.raven,
})
