import type { SupabaseClient } from '@supabase/supabase-js'
import type { ReadyAuthConfig } from '@raven/core'

// What Sparrow asks of Supabase Auth: sign in with a password, follow the session, end it.
export type AuthClient = Pick<
  SupabaseClient['auth'],
  'signInWithPassword' | 'signOut' | 'getSession' | 'onAuthStateChange'
>

type CreateAuthClientProps = { config: ReadyAuthConfig }

/**
 * Builds the client Raven's config names, loading Supabase's code only now. It keeps the session
 * in the browser's storage and renews the access token before it expires, announcing each new one.
 */
export const createAuthClient = async ({ config }: CreateAuthClientProps): Promise<AuthClient> => {
  const { createClient } = await import('@supabase/supabase-js')
  return createClient(config.supabaseUrl, config.publishableKey).auth
}
