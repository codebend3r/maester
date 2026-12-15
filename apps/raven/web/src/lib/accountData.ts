import type { AccountDataClient } from '@raven/core'
import { accountDataOf } from '@raven/ui/auth'
import { authConfigQuery } from '@/lib/queries'
import { currentAccessToken, useAuthSession } from '@/stores/authSession'

// The account database's clients for the home server's Supabase project, and the hook that reads them.
export const { accountDataFor, useAccountData } = accountDataOf({
  authConfigQuery,
  readAccessToken: currentAccessToken,
  useUserId: () => useAuthSession((state) => state.session?.userId ?? null),
})

// What a change to the account's own rows needs: its database, and who is signed in.
export type AccountKeeping = { client: AccountDataClient; userId: string }

// The account's database and who it is for, or null where nothing can be kept: accounts off, or no one signed in.
export const useAccountKeeping = (): AccountKeeping | null => {
  const { client, userId } = useAccountData()
  return client === null || userId === null ? null : { client, userId }
}
