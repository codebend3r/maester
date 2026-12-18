import {
  DEFAULT_PLAYBACK_SETTINGS,
  type MediaItem,
  type MediaTracks,
  PLAYBACK_MODES,
  type PlaybackSettings,
  isPictureSubtitle,
  preferredAudio,
  preferredSubtitle,
  resumeAtFor,
} from '@raven/core'
import { HTTP_STATUSES } from '@shared/http'
import { type WarmUp, usePlayerPrefs, useWarmUp } from '@raven/ui/headless'

import { api } from '@/lib/api'
import { markersQuery, mediaQuery, playbackSettingsQuery, tracksQuery } from '@/lib/queries'
import { queryClient } from '@/lib/queryClient'
import { firstRenditionOf, ladderBasisOf } from '@/player/firstRendition'
import { streamWarmUps } from '@/player/streamWarmUps'
import { APP_HOSTS, type AppHostKind, useAppHostStore } from '@/stores/appHost'

type WarmStreamProps = {
  media: MediaItem
  tracks: MediaTracks | null
  policy: PlaybackSettings
  // Where Play opens, in seconds; null for where the video last stopped.
  at: number | null
}

/**
 * Has the server start the converted stream the player's first request will ask for (the same
 * way, size, audio, burn and start, from the same prefs) and hold it, so that request claims
 * frames already cut. A file the browser plays as it is needs nothing.
 */
const warmStream = async ({ media, tracks, policy, at }: WarmStreamProps): Promise<void> => {
  const prefs = usePlayerPrefs.getState()
  const audio = preferredAudio({ tracks, language: prefs.audioLanguage })
  const subtitleId = preferredSubtitle({
    tracks,
    isOn: prefs.subtitles.on,
    language: prefs.subtitles.language,
  })
  const subtitle = tracks?.subtitles.find((track) => track.id === subtitleId) ?? null
  const basis = ladderBasisOf({
    media,
    policy,
    isDefaultAudio: audio == null || audio === (tracks?.defaultAudio ?? null),
    videoQuality: prefs.videoQuality,
  })
  const rendition = firstRenditionOf({
    basis,
    burn: isPictureSubtitle(subtitle) ? subtitle.id : null,
  })
  if (rendition === null) return
  const { mode, quality, burn } = rendition
  if (mode === PLAYBACK_MODES.direct) return
  const start = resumeAtFor({ at: at ?? 0, media })
  const warm = streamWarmUps.prepare()
  const asking = new AbortController()
  const response = await fetch(
    api.streamUrl({ id: media.id, mode, start, audio, quality, burn, warm }),
    { credentials: 'include', signal: asking.signal },
  )
  // A server that holds nothing (an older one) streams the whole video instead: let it go.
  if (response.status !== HTTP_STATUSES.noContent) {
    asking.abort()
    return
  }
  streamWarmUps.hold({ ask: { mediaId: media.id, mode, audio, burn, quality, start }, warm })
}

// Where the server's stream is readied: in a browser's own player; Raven plays the server's titles in mpv.
const STREAM_WARMS = {
  [APP_HOSTS.browser]: warmStream,
  [APP_HOSTS.desktop]: async () => undefined,
} as const satisfies Record<AppHostKind, (props: WarmStreamProps) => Promise<void>>

/**
 * Readies a video for its watch page: what the page and the player read before the first frame
 * (the video, its tracks, its markers and the server's playback settings) lands in the query
 * cache, so Play waits on none of it, and in a browser a converted stream is started on the
 * server and held for the player's first request.
 */
export const warmWatch: WarmUp = async ({ mediaId, at }) => {
  const [media, tracks, settings] = await Promise.all([
    queryClient.fetchQuery(mediaQuery(mediaId)),
    queryClient.fetchQuery(tracksQuery(mediaId)).catch(() => null),
    queryClient.fetchQuery(playbackSettingsQuery).catch(() => null),
    queryClient.prefetchQuery(markersQuery(mediaId)),
  ])
  const warm = STREAM_WARMS[useAppHostStore.getState().host.kind]
  await warm({ media, tracks, policy: settings?.settings ?? DEFAULT_PLAYBACK_SETTINGS, at })
}

// Readies the video a page's Play opens, once the page has stood a moment; nothing for none.
export const useWatchWarmUp = (mediaId: number | null): void =>
  useWarmUp({ target: mediaId === null ? null : { mediaId, at: null }, warm: warmWatch })
