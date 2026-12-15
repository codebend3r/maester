import { accountDataOf } from '@raven/ui/auth'
import { queries } from '@/lib/queries'
import { useAuthSession } from '@/stores/authSession'

// The account database's clients for Raven's Supabase project, and the hook that reads them.
export const { accountDataFor, useAccountData } = accountDataOf({
  authConfigQuery: queries.authConfigQuery,
  readAccessToken: () => useAuthSession.getState().session?.accessToken ?? null,
  useUserId: () => useAuthSession((state) => state.session?.userId ?? null),
})
