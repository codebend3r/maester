import { type RequesterReads, accountNamesOf } from '@raven/core'
import { useQuery } from '@tanstack/react-query'
import { ACCESS_KINDS, useAccessState } from '@/lib/accessState'
import { useCanManage } from '@/lib/management'
import { everyonesRequestsQuery } from '@/lib/queries'
import { useAccounts } from '@/lib/useAccounts'

/**
 * What names whoever asked for a title, as core's `requesterOf` reads it: the viewer's own email,
 * and for whoever manages raven every account's requests and the members' emails.
 */
export const useRequesterReads = (): RequesterReads => {
  const access = useAccessState()
  const canManage = useCanManage()
  const { data: everyone } = useQuery({ ...everyonesRequestsQuery, enabled: canManage })
  const names = accountNamesOf(useAccounts())
  const ownEmail = access.kind === ACCESS_KINDS.approved ? access.account.email : null
  return { ownEmail, everyone, names }
}
