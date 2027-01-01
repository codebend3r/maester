import {
  type MediaItem,
  PLAYBACK_MODES,
  type PlaybackMode,
  type PlaybackPlan,
  type PlaybackSettings,
  type StreamQuality,
  TRANSCODINGS,
  type VideoQuality,
  offeredQualities,
  planOnSupport,
  playSupportOf,
  preferredQualityOf,
} from '@raven/core'

import { VEGA_PLAY_TABLE } from '@/playback/vegaPlayTable'
import type { DeviceChoices } from '@/prefs/deviceChoices'

const SUPPORT = playSupportOf(VEGA_PLAY_TABLE)

// The viewer's playback choices on this TV, which narrow the server's policy and never widen it.
export type PlaybackPrefs = DeviceChoices & {
  // The most picture a video plays at here; a larger file starts converted down to it.
  videoQuality: VideoQuality
}

// A plan, and what this TV's Settings made of it.
export type VegaPlan = PlaybackPlan & {
  // The size the transcode is asked for; null where the file plays as the plan has it.
  preferred: StreamQuality | null
  // Whether only this TV's Allow conversion, turned off, leaves the video no way to play.
  isHeldBackHere: boolean
}

type PlanForProps = { media: MediaItem; settings: PlaybackSettings; prefs: PlaybackPrefs }

/**
 * The ways to play a video on Vega under the server's policy and this TV's own Settings, as the
 * device app plans them. With conversion not allowed here, a server that would transcode only
 * repackages. A maybe is tried as it is first only while the viewer asks for the original file,
 * else once nothing sure is left. A file larger than this TV's video quality starts at the
 * transcode, asked for the size that fits it, with the other ways behind it.
 */
export const planFor = ({ media, settings, prefs }: PlanForProps): VegaPlan => {
  const isConversionTaken = !prefs.isTranscodeAllowed && settings.transcoding === TRANSCODINGS.on
  const policy = isConversionTaken ? { ...settings, transcoding: TRANSCODINGS.remuxOnly } : settings
  const plan = planOnSupport({
    media,
    support: SUPPORT,
    policy,
    shouldTryMaybes: prefs.shouldPreferDirectPlay,
  })
  const isHeldBackHere = isConversionTaken && plan.modes.length === 0
  const preferred = plan.modes.includes(PLAYBACK_MODES.transcode)
    ? preferredQualityOf({
        media,
        offered: offeredQualities({ media, maxHeight: settings.maxHeight }),
        preferred: prefs.videoQuality,
      })
    : null
  if (preferred === null) return { ...plan, preferred, isHeldBackHere }
  const others = plan.modes.filter((mode) => mode !== PLAYBACK_MODES.transcode)
  return { ...plan, modes: [PLAYBACK_MODES.transcode, ...others], preferred, isHeldBackHere }
}

// A way to play a video: how it is sent, and the size a transcode is asked for; null for the server's own.
export type PlayWay = { mode: PlaybackMode; quality: StreamQuality | null }

type WayOfProps = { plan: VegaPlan; mode: PlaybackMode }

// One of the plan's ways, with the size it is asked for: only a transcode has one.
export const wayOf = ({ plan, mode }: WayOfProps): PlayWay => ({
  mode,
  quality: mode === PLAYBACK_MODES.transcode ? plan.preferred : null,
})
