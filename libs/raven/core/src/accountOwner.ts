import { isRecord, isString } from '@/schema'

// What an account signing in does to what a device keeps for its owner: its downloads, its songs' progress.
export const OWNER_DECISIONS = {
  // Nobody signed in, or their owner: it stays as it is.
  keep: 'keep',
  // It has no owner yet, as what was kept before owners were: the account claims it.
  claim: 'claim',
  // Another account's: it all goes, and the newcomer owns what follows.
  replace: 'replace',
} as const

type OwnerDecision = (typeof OWNER_DECISIONS)[keyof typeof OWNER_DECISIONS]

export type OwnerDecisionOfProps = {
  // The account what is kept belongs to; null for none yet.
  ownerId: string | null
  // The account signed in now; null signed out.
  accountId: string | null
}

/**
 * What a device keeps for its owner does as `accountId` signs in. A sign-out, a session that
 * lapses and the same account signing back in keep it; only a different account removes it, so
 * the next account never sees the last one's.
 */
export const ownerDecisionOf = ({ ownerId, accountId }: OwnerDecisionOfProps): OwnerDecision => {
  if (accountId === null || ownerId === accountId) return OWNER_DECISIONS.keep
  return ownerId === null ? OWNER_DECISIONS.claim : OWNER_DECISIONS.replace
}

// The owner a persisted value names: a string, or null for none, as an older version kept none.
export const savedOwnerOf = (saved: unknown): string | null =>
  isRecord(saved) && isString(saved.ownerId) ? saved.ownerId : null
