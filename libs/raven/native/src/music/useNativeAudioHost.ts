import { AUDIO_PLATFORMS, type ApiClient, type Track } from '@raven/core'
import type { DeviceSpotOf } from '@raven/ui/headless'
import { useMemo } from 'react'
import { Platform } from 'react-native'

import { type TrackPlan, audioItemOf } from '@/music/audioItem'
import type { CarBrowse } from '@/music/carBrowse'
import { useNativePlayerHost } from '@/music/useNativePlayerHost'
import type { MediaSources } from '@/servers/mediaAccess'
import type { AppServer } from '@/servers/serverList'

/** The player the music comes out of here: ExoPlayer on Android, AVPlayer on Apple's devices. */
export const DEVICE_AUDIO_PLATFORM = Platform.select({
  android: AUDIO_PLATFORMS.android,
  default: AUDIO_PLATFORMS.apple,
})

type UseNativeAudioHostProps = {
  api: ApiClient
  server: AppServer
  sourcesFor: (server: AppServer) => Pick<MediaSources, 'trackSource'>
  plan: TrackPlan
  car?: CarBrowse
  deviceSpotOf?: DeviceSpotOf
}

/** Opens ticketed tracks or downloads through the shared native player, with its lock-screen and car controls. */
export const useNativeAudioHost = ({
  api,
  server,
  sourcesFor,
  plan,
  car,
  deviceSpotOf,
}: UseNativeAudioHostProps): void => {
  const itemOf = useMemo(
    () => (track: Track) =>
      audioItemOf({
        server: { api, sources: sourcesFor(server) },
        track,
        platform: DEVICE_AUDIO_PLATFORM,
        plan,
      }),
    [api, server, sourcesFor, plan],
  )
  useNativePlayerHost({ api, itemOf, car, deviceSpotOf })
}
