import type { MediaItem, PlaybackSettings } from '@raven/core'
import { useWarmUp } from '@raven/ui/warmUp'

import { type PlaybackPrefs, planFor, wayOf } from '@/playback/plan'
import { readMediaAccess } from '@/player/mediaAccess'
import { warmUpsFor } from '@/player/warmUps'
import { usePlaybackPrefs } from '@/prefs/prefs'
import { usePlaybackSettings } from '@/queries/queries'
import { api } from '@/server/server'

// The app's one set of warm-ups, which the item page readies and the player claims.
export const vegaWarmUps = warmUpsFor({
  api,
  readAccess: readMediaAccess,
  open: async (uri) => {
    await fetch(uri)
  },
  now: Date.now,
})

type WarmVideoProps = { media: MediaItem; settings: PlaybackSettings; prefs: PlaybackPrefs }

// Readies a video the way the player first plays it, by the same plan; one with no way readies nothing.
const warmVideo = async ({ media, settings, prefs }: WarmVideoProps): Promise<void> => {
  const plan = planFor({ media, settings, prefs })
  const [mode] = plan.modes
  if (mode !== undefined) await vegaWarmUps.warm({ media, ...wayOf({ plan, mode }) })
}

type UseVegaWarmUpProps = {
  // The video Play opens next; null while there is none to ready.
  media: MediaItem | null
}

/**
 * Readies `media` once it has stood a moment, so Play starts at once: a title page's video, or
 * what plays next from the credits on. Nothing is readied until the server's playback policy,
 * which picks the way, is known.
 */
export const useVegaWarmUp = ({ media }: UseVegaWarmUpProps): void => {
  const settings = usePlaybackSettings().data?.settings ?? null
  const prefs = usePlaybackPrefs()
  const ready = media === null || settings === null ? null : { media, settings, prefs }
  useWarmUp({
    target: ready === null ? null : { mediaId: ready.media.id, at: null },
    warm: () => (ready === null ? Promise.resolve() : warmVideo(ready)),
  })
}
