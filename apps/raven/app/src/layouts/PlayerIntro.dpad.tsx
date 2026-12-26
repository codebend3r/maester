import type { IntroOffer } from '@/layouts/introOffer'
import { PillButton } from '@/layouts/PlayerButtons.dpad'
import { PlayerCardSlot } from '@/layouts/PlayerCardSlot.dpad'

type IntroCardProps = { offer: IntroOffer; lift: number }

/**
 * Skip intro, or Undo skip, at the bottom right over the video while the intro prompts, whether
 * or not the controls show, as the web player's does. It takes the remote as it appears, so one
 * press skips; once the prompt is over the controls carry it while the intro lasts.
 */
export const IntroCard = ({ offer, lift }: IntroCardProps) => (
  <PlayerCardSlot lift={lift}>
    <PillButton isOnGlass onPress={offer.onPress} shouldFocusOnMount text={offer.label} />
  </PlayerCardSlot>
)
