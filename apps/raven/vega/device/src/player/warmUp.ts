import type { MediaItem, PlaybackPolicy } from '@raven/core'
import { useWarmUp } from '@raven/ui/warmUp'

import { planFor } from '@/playback/plan'
import { readMediaAccess } from '@/player/mediaAccess'
import { warmUpsFor } from '@/player/warmUps'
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

type WarmVideoProps = { media: MediaItem; policy: PlaybackPolicy }

// Readies a video the way the player first plays it, by the same plan; one with no way readies nothing.
const warmVideo = async ({ media, policy }: WarmVideoProps): Promise<void> => {
  const [mode] = planFor({ media, policy }).modes
  if (mode !== undefined) await vegaWarmUps.warm({ media, mode })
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
  const policy = usePlaybackSettings().data?.settings ?? null
  const ready = media === null || policy === null ? null : { media, policy }
  useWarmUp({
    target: ready === null ? null : { mediaId: ready.media.id, at: null },
    warm: () => (ready === null ? Promise.resolve() : warmVideo(ready)),
  })
}
