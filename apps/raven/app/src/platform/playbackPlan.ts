import {
  MEDIA_ORIGIN_KINDS,
  type MediaItem,
  PLAYBACK_MODES,
  type PlaybackPlan,
  type PlaybackPolicy,
  type PlaybackSettings,
  type StreamQuality,
  TRANSCODINGS,
  type PlayNetwork,
  type VideoQuality,
  offeredQualities,
  planForNetwork,
  planOnSupport,
  preferredQualityOf,
} from '@raven/core'
import { awayCappedQualityOf } from '@raven/native/headless'

import { canPlayFor } from '@/platform/canPlay'
import type { AppPlatform } from '@/platform/platform'
import type { AppPrefsValues } from '@/stores/appPrefs'

// The viewer's playback choices on this device, which narrow the server's policy.
export type PlaybackPrefs = Pick<
  AppPrefsValues,
  'shouldPreferDirectPlay' | 'isTranscodeAllowed' | 'awayMaxHeight'
> & {
  // The most picture a video plays at on this device, from the player's own preferences.
  videoQuality: VideoQuality
}

// A plan, and the size its transcode asks where the viewer picks none by hand.
export type PlayPlan = PlaybackPlan & {
  // The size this device's video quality holds the file to; null where the file plays as the plan has it.
  preferred: StreamQuality | null
}

// Why a file has no way to play once this device's Settings took the transcode away.
export const TRANSCODING_OFF_HERE = "Allow conversion is off in this device's Settings."

type PlanForProps = {
  platform: AppPlatform
  media: MediaItem
  policy: PlaybackPolicy
  // The height the server's settings cap a transcode at, which no size asked is over.
  maxHeight: PlaybackSettings['maxHeight']
  prefs: PlaybackPrefs
  // Where the video plays from, as `mediaAccessFor`'s `networkFor` tells it.
  network: PlayNetwork
}

/**
 * The ways to play a video on a platform, as core's `planPlayback` plans them from the
 * platform's table under the server's policy narrowed by `prefs`, never widened: with
 * transcoding not allowed here, a server that would transcode only remuxes. The original file
 * is planned with its default audio, since direct play switches audio tracks itself. A maybe in
 * the table is tried as it is only while the viewer prefers direct play, or when nothing else
 * is left.
 * Subtitles never change the plan: every platform shows a file's text subtitles while it plays
 * the file as it is, raven's own cues on Apple's and the player's own tracks on Android TV.
 * Away from home (`network`), core's `planForNetwork` starts a file over the server's remote
 * limit at the transcode, as Plex does, with the other ways behind it to step down to; at home
 * the plan is as it was.
 * A file larger than this device's video quality starts at the transcode too, asked for the size
 * that fits it, with the other ways behind it, as the web starts it; at "Highest available", or
 * with no transcode in the plan, nothing of the plan changes.
 */
export const planFor = ({ network, maxHeight, ...props }: PlanForProps): PlayPlan => {
  const plan = planForNetwork({ plan: planHere(props), media: props.media, ...network })
  const preferred = preferredIn({ plan, maxHeight, network, ...props })
  return preferred === null
    ? { ...plan, preferred }
    : { ...plan, modes: transcodeFirst(plan.modes), preferred }
}

const transcodeFirst = (modes: PlaybackPlan['modes']): PlaybackPlan['modes'] => [
  PLAYBACK_MODES.transcode,
  ...modes.filter((mode) => mode !== PLAYBACK_MODES.transcode),
]

type PreferredInProps = Pick<PlanForProps, 'media' | 'maxHeight' | 'prefs' | 'network'> & {
  plan: PlaybackPlan
}

/**
 * The size this device's video quality holds the file to, under the away cap from the public
 * origin, as its source is then asked for; null where the plan cannot convert the file, or the
 * file fits as it is.
 */
const preferredIn = ({
  plan,
  media,
  maxHeight,
  prefs,
  network,
}: PreferredInProps): StreamQuality | null => {
  if (!plan.modes.includes(PLAYBACK_MODES.transcode)) return null
  const preferred = preferredQualityOf({
    media,
    offered: offeredQualities({ media, maxHeight }),
    preferred: prefs.videoQuality,
  })
  const origin = network.origin?.kind ?? null
  if (preferred === null || origin !== MEDIA_ORIGIN_KINDS.public) return preferred
  return awayCappedQualityOf({ preferred, maxHeight: prefs.awayMaxHeight })
}

type PlanHereProps = Omit<PlanForProps, 'network' | 'maxHeight'>

// The plan on this device under its prefs, wherever it plays from.
const planHere = ({ platform, media, policy, prefs }: PlanHereProps): PlaybackPlan => {
  const isTranscodeTaken = !prefs.isTranscodeAllowed && policy.transcoding === TRANSCODINGS.on
  const policyHere = isTranscodeTaken ? { ...policy, transcoding: TRANSCODINGS.remuxOnly } : policy
  const chosen = planOnSupport({
    media,
    support: canPlayFor(platform),
    policy: policyHere,
    shouldTryMaybes: prefs.shouldPreferDirectPlay,
  })
  return isTranscodeTaken && chosen.modes.length === 0
    ? { ...chosen, problems: [...chosen.problems, TRANSCODING_OFF_HERE] }
    : chosen
}
