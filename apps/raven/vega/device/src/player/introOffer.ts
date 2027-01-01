import type { useSkipIntro } from '@raven/ui/settings'

import { VEGA_COPY } from '@/copy'

// What Select does over the intro, and what it is called.
export type IntroOffer = { label: string; onSelect: () => void }

type SkipIntro = ReturnType<typeof useSkipIntro>

/**
 * What the intro offers: Undo skip for a few seconds after it skipped by itself, else Skip intro
 * over its first seconds. Null for the rest of it, where Select plays and pauses as ever.
 */
export const introOfferOf = ({
  isInside,
  isPrompting,
  skip,
  undo,
}: SkipIntro): IntroOffer | null => {
  if (undo !== null) return { label: VEGA_COPY.player.undoSkip, onSelect: undo }
  if (!isInside || !isPrompting) return null
  return { label: VEGA_COPY.player.skipIntro, onSelect: skip }
}
