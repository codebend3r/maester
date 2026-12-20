import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  HERO_PICK_KINDS,
  type HeroCuration,
  type HeroPick,
  heroPicksOf,
  isSamePick,
} from '@raven/core'
import { Button, useToasts } from '@raven/ui'
import { afterHeroCurated, mutationKeys } from '@raven/ui/headless'
import { HERO_TOGGLE_COPY } from '@/components/HeroToggle/copy'
import { api } from '@/lib/api'
import { heroCurationQuery } from '@/lib/queries'

type HeroToggleProps = {
  itemId: number
  // The library whose pictures the page shows, so the hero shows a show as that library does; null for a movie, shown by its best file.
  libraryId: number | null
}

type HeroTitleProps = { isFull: boolean; isShown: boolean; limit: number }

// What the switch says it will do on a hover.
const heroTitle = ({ isFull, isShown, limit }: HeroTitleProps): string => {
  if (isFull) return HERO_TOGGLE_COPY.heroFull(limit)
  if (isShown) return HERO_TOGGLE_COPY.takeOut
  return HERO_TOGGLE_COPY.putIn
}

type HeroSwitchProps = HeroToggleProps & { curation: HeroCuration }

const HeroSwitch = ({ itemId, libraryId, curation }: HeroSwitchProps) => {
  const queryClient = useQueryClient()
  const showNotice = useToasts((state) => state.show)
  const update = useMutation({
    mutationKey: mutationKeys.heroCuration,
    mutationFn: (picks: HeroPick[]) => api.setHeroCuration({ picks }),
    onError: (error) => showNotice(error.message),
    onSettled: () => afterHeroCurated(queryClient),
  })
  const pick: HeroPick = { kind: HERO_PICK_KINDS.item, id: itemId, libraryId }
  // Only the admin's own lineup counts: the newest releases standing in for one are nobody's picks.
  const picks = curation.isCurated ? heroPicksOf(curation.entries) : []
  const isIn = (list: readonly HeroPick[]) => list.some((each) => isSamePick({ a: each, b: pick }))
  // While the server answers the switch shows what it asked for, and goes back if refused.
  const isShown = update.isPending ? isIn(update.variables) : isIn(picks)
  const isFull = !isShown && picks.length >= curation.limit
  const next = isShown
    ? picks.filter((each) => !isSamePick({ a: each, b: pick }))
    : [...picks, pick]
  return (
    <Button
      icon="pin"
      aria-pressed={isShown}
      disabled={isFull || update.isPending}
      title={heroTitle({ isFull, isShown, limit: curation.limit })}
      onClick={() => update.mutate(next)}
    >
      {isShown ? HERO_TOGGLE_COPY.inHero : HERO_TOGGLE_COPY.addToHero}
    </Button>
  )
}

/**
 * The admin's switch for one movie or show: whether home's hero shows it,
 * kept as the last title of the admin's lineup on Curate. Mount it inside
 * `AdminOnly`, so only a manager asks for the curation. It waits for the
 * curation, and a title not yet in is held back while the lineup is full.
 * A show goes in as `libraryId` shows it, with the poster chosen there.
 */
export const HeroToggle = ({ itemId, libraryId }: HeroToggleProps) => {
  const curation = useQuery(heroCurationQuery)
  return (
    curation.data !== undefined && (
      <HeroSwitch itemId={itemId} libraryId={libraryId} curation={curation.data} />
    )
  )
}
