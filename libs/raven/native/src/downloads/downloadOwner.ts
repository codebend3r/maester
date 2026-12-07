import { OWNER_DECISIONS, type OwnerDecisionOfProps, ownerDecisionOf } from '@raven/core'

type KeepForOwnerProps = OwnerDecisionOfProps & {
  // Removes every download, files too.
  removeAll: () => Promise<void>
  // Writes the downloads' new owner.
  own: (ownerId: string | null) => void
}

/**
 * Carries out `ownerDecisionOf` on a downloads store: claims them for `accountId` when they have
 * no owner, removes them all and hands them to it when another account owns them, and keeps
 * them otherwise. Answers whether they were removed.
 */
export const keepForOwner = async ({
  ownerId,
  accountId,
  removeAll,
  own,
}: KeepForOwnerProps): Promise<boolean> => {
  const decision = ownerDecisionOf({ ownerId, accountId })
  if (decision === OWNER_DECISIONS.keep) return false
  if (decision === OWNER_DECISIONS.replace) await removeAll()
  own(accountId)
  return decision === OWNER_DECISIONS.replace
}
