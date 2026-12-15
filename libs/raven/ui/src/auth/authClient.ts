import type { SupabaseClient } from '@supabase/supabase-js'
import type { ReadyAuthConfig } from '@raven/core'

// Supabase Auth as a web page holds it; each app reads it through a `Pick` of the calls it makes.
export type AuthClient = SupabaseClient['auth']

type CreateAuthClientProps = { config: ReadyAuthConfig }

/**
 * Builds the client the server's config names, loading Supabase's code only now: it is the
 * biggest part of what a first visit would otherwise download before the sign-in page draws. It
 * keeps the session in one host-only cookie, under the name Raven's server reads, so an `<audio>`
 * or an `<img>` on the page's own origin carries it with no header of its own.
 */
export const createAuthClient = async ({ config }: CreateAuthClientProps): Promise<AuthClient> => {
  const { createBrowserClient } = await import('@supabase/ssr')
  return createBrowserClient(config.supabaseUrl, config.publishableKey, {
    cookieOptions: { name: config.cookieName, sameSite: 'lax', path: '/' },
  }).auth
}
