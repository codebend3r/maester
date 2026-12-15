import {
  AUDIO_PLAYER_EVENTS,
  type AudioItem,
  type AudioPlayerEvent,
  audioPlayer,
} from '@raven/audio'
import { type ApiClient, type Track } from '@raven/core'
import { resampleSpectrum } from '@/music/soundSpectrum'
import {
  AUDIO_STATES,
  type DeviceSpotOf,
  playingTrackOf,
  runRemoteCommand,
  useAudioQueue,
  useSoundMeter,
  useTrackRate,
  useWindowedAudioHost,
} from '@raven/ui/headless'
import { useEffect, useEffectEvent, useMemo, useRef } from 'react'

import { type CarBrowse, NO_CAR_BROWSE } from '@/music/carBrowse'
import { nativePlayerOf } from '@/music/nativePlayer'
import { watchAppHide } from '@/player/watchAppHide'

type UseNativePlayerHostProps = {
  api: ApiClient
  itemOf: (track: Track) => Promise<AudioItem>
  car?: CarBrowse
  deviceSpotOf?: DeviceSpotOf
}

// One native music driver on phones, tablets and TVs, including the read-only spectrum the UI draws.
export const useNativePlayerHost = ({
  api,
  itemOf,
  car = NO_CAR_BROWSE,
  deviceSpotOf,
}: UseNativePlayerHostProps): void => {
  const engine = useAudioQueue((store) => store.engine)
  const player = useMemo(() => nativePlayerOf({ audio: audioPlayer, itemOf }), [itemOf])
  const host = useWindowedAudioHost({ api, player, watchHide: watchAppHide, deviceSpotOf })
  const track = useAudioQueue(playingTrackOf)
  const rate = useTrackRate({ api, track })
  const spectrum = useRef<readonly number[]>([])

  useEffect(
    () =>
      useSoundMeter
        .getState()
        .claim(({ count }) => resampleSpectrum({ spectrum: spectrum.current, count })),
    [],
  )

  useEffect(() => {
    audioPlayer
      .setRate(rate)
      .catch(() => console.warn('Raven could not set how fast the track plays.'))
  }, [rate])

  const onEvent = useEffectEvent((event: AudioPlayerEvent) => {
    switch (event.type) {
      case AUDIO_PLAYER_EVENTS.levels:
        spectrum.current = event.spectrum
        return
      case AUDIO_PLAYER_EVENTS.state:
        engine.time({ position: event.position, duration: event.duration })
        if (event.isBuffering) return engine.state(AUDIO_STATES.loading)
        return engine.state(event.isPlaying ? AUDIO_STATES.playing : AUDIO_STATES.paused)
      case AUDIO_PLAYER_EVENTS.advanced:
        spectrum.current = []
        return host.advanced()
      case AUDIO_PLAYER_EVENTS.ended:
        return host.ended()
      case AUDIO_PLAYER_EVENTS.error:
        return engine.failed(event.message)
      case AUDIO_PLAYER_EVENTS.remote:
        return runRemoteCommand(event.command)
      case AUDIO_PLAYER_EVENTS.browse:
        return car.browse(event)
      case AUDIO_PLAYER_EVENTS.playFromBrowse:
        return car.play(event)
      default: {
        const unreachable: never = event
        return unreachable
      }
    }
  })

  useEffect(() => {
    const subscription = audioPlayer.onEvent({
      listener: (event) => onEvent(event),
      onUnknown: () => console.warn('Raven ignored a player event it does not understand.'),
    })
    return () => subscription.remove()
  }, [])
}
