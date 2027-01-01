import { DEFAULT_PLAYBACK_SETTINGS, preferredAudio, resumeAtFor } from '@raven/core'
import { type WarmUp, usePlayerPrefs } from '@raven/ui/headless'
import type { QueryClient } from '@tanstack/react-query'

import { DEVICE_PLATFORM } from '@/platform/devicePlatform'
import { planFor } from '@/platform/playbackPlan'
import { mediaSourcesFor } from '@/player/mediaSources'
import type { AppQueries } from '@/queries/useAppQueries'
import { useAppPrefs } from '@/stores/appPrefs'

type WarmUpForProps = { session: AppQueries; client: QueryClient }

/**
 * Readies a video on the server in use as its player would first ask for it: the same plan,
 * from the same settings, tracks, prefs and network, the audio track the player picks first and
 * the spot it opens at, so the player's first source claims the session the warm-up opened. The
 * reads land in the query cache, which the player then reads without waiting. A download plays
 * from the device and is left alone, since the player never asks the server for it.
 */
export const warmUpFor =
  ({ session, client }: WarmUpForProps): WarmUp =>
  async ({ mediaId, at }) => {
    const sources = mediaSourcesFor(session.server)
    const [media, tracks, settings, network] = await Promise.all([
      client.fetchQuery(session.queries.mediaQuery(mediaId)),
      client.fetchQuery(session.queries.tracksQuery(mediaId)).catch(() => null),
      client.fetchQuery(session.queries.playbackSettingsQuery).catch(() => null),
      sources.networkFor(mediaId),
    ])
    const { shouldPreferDirectPlay, isTranscodeAllowed, awayMaxHeight } = useAppPrefs.getState()
    const { videoQuality, audioLanguage } = usePlayerPrefs.getState()
    const policy = settings?.settings ?? DEFAULT_PLAYBACK_SETTINGS
    const plan = planFor({
      platform: DEVICE_PLATFORM,
      media,
      policy,
      maxHeight: policy.maxHeight,
      prefs: { shouldPreferDirectPlay, isTranscodeAllowed, awayMaxHeight, videoQuality },
      network,
    })
    const [mode] = plan.modes
    if (mode === undefined) return
    await sources.warm({
      media,
      mode,
      audio: preferredAudio({ tracks, language: audioLanguage }),
      burn: null,
      quality: null,
      preferred: plan.preferred,
      start: resumeAtFor({ at: at ?? 0, media }),
    })
  }
