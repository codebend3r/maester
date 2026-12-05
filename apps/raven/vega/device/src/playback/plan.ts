import {
  type MediaItem,
  type PlaybackPlan,
  type PlaybackPolicy,
  planOnSupport,
  playSupportOf,
} from '@raven/core'

import { VEGA_PLAY_TABLE } from '@/playback/vegaPlayTable'

const SUPPORT = playSupportOf(VEGA_PLAY_TABLE)

type PlanForProps = { media: MediaItem; policy: PlaybackPolicy }

/**
 * The ways to play a video on Vega under the server's policy. Vega has no Settings yet, so a
 * maybe is tried as it is only when nothing sure is left.
 */
export const planFor = ({ media, policy }: PlanForProps): PlaybackPlan =>
  planOnSupport({ media, support: SUPPORT, policy, shouldTryMaybes: false })
