import {
  type MediaItem,
  type PlaybackSettings,
  PLAYBACK_MODES,
  offeredQualities,
  planPlayback,
  preferredQualityOf,
} from '@raven/core'
import { browserCanPlay, browserCanStream } from '@raven/ui/canPlay'
import type { Rendition } from '@/player/rendition'

type PreferredQuality = Parameters<typeof preferredQualityOf>[0]['preferred']

type LadderBasisOfProps = {
  media: MediaItem
  policy: PlaybackSettings
  isDefaultAudio: boolean
  // The size this device prefers, from the player's prefs.
  videoQuality: PreferredQuality
}

/**
 * What every way of playing a file in this browser starts from: the plan, whether the server
 * may convert it, the sizes it offers and the one this device prefers, if smaller than the file.
 */
export const ladderBasisOf = ({
  media,
  policy,
  isDefaultAudio,
  videoQuality,
}: LadderBasisOfProps) => {
  const plan = planPlayback({
    media,
    canPlay: browserCanPlay,
    canStream: browserCanStream,
    defaultAudio: isDefaultAudio,
    policy,
  })
  const canConvert = plan.modes.includes(PLAYBACK_MODES.transcode)
  const qualities = canConvert ? offeredQualities({ media, maxHeight: policy.maxHeight }) : []
  const preferred = preferredQualityOf({ media, offered: qualities, preferred: videoQuality })
  return { plan, canConvert, qualities, preferred }
}

type LadderBasis = ReturnType<typeof ladderBasisOf>

type FirstRenditionOfProps = {
  basis: LadderBasis
  // A picture subtitle's track id: only a transcode burns it in.
  burn: string | null
}

/**
 * The way the player opens a file before anything has failed or been picked by hand: a burn's
 * transcode, else the preferred smaller size's transcode, else the plan's best way; null for none.
 */
export const firstRenditionOf = ({ basis, burn }: FirstRenditionOfProps): Rendition | null => {
  const { plan, canConvert, preferred } = basis
  if (burn !== null && canConvert) {
    return { mode: PLAYBACK_MODES.transcode, quality: preferred ?? null, burn }
  }
  if (preferred != null) return { mode: PLAYBACK_MODES.transcode, quality: preferred, burn: null }
  const [mode] = plan.modes
  return mode === undefined ? null : { mode, quality: null, burn: null }
}
