import type { Track } from '@raven/core'
import { AUDIO_STATES, type DeviceSpotOf, playingTrackOf, useAudioQueue } from '@raven/ui/headless'
import { type HeardSong, type SongSave, resumeAtOf, songLeftOf, songStepOf } from '@raven/wren'
import { useEffect, useEffectEvent, useRef } from 'react'

import type { WrenClient } from '@/client'
import { useSongProgress } from '@/stores/songProgress'

// Calls `onLeave` as the app is about to go, and hands back the way to stop listening.
type WatchLeave = (onLeave: () => void) => () => void

// An app that keeps nothing as it goes: React Native's player outlives its screens.
const NEVER_LEAVES: WatchLeave = () => () => undefined

// The server whose songs are kept, by the id the device keeps them under.
type ServerProps = Pick<WrenClient, 'serverId'>

type UseKeepSongProgressProps = ServerProps & {
  // How the app hears it is going, so the last spot is kept: the web's page hiding.
  watchLeave?: WatchLeave
}

/**
 * Keeps each song's progress on this device as the queue plays it: where it was left partway,
 * as it pauses, every few seconds of play, as another song takes over and as the app goes, and
 * when it played to its end. The music host mounts it beside its player, so whatever plays is kept.
 */
export const useKeepSongProgress = ({
  serverId,
  watchLeave = NEVER_LEAVES,
}: UseKeepSongProgressProps): void => {
  const track = useAudioQueue(playingTrackOf)
  const position = useAudioQueue((store) => store.position)
  const isPlaying = useAudioQueue((store) => store.state === AUDIO_STATES.playing)
  const heard = useRef<HeardSong<Track> | null>(null)

  const keep = useEffectEvent((saves: readonly SongSave<Track>[]) => {
    const { note } = useSongProgress.getState()
    saves.forEach((save) => note({ serverId, ...save }))
  })
  useEffect(() => {
    const step = songStepOf({ heard: heard.current, track, position, isPlaying })
    heard.current = step.heard
    keep(step.saves)
  }, [track, position, isPlaying])
  useEffect(() => () => keep(songLeftOf(heard.current)), [])
  useEffect(() => watchLeave(() => keep(songLeftOf(heard.current))), [watchLeave])
}

/**
 * Where this device left a server's song, read as it starts, for the music host to start it at.
 * The server's id is read as each song starts, so a client whose id can change is read afresh.
 */
export const deviceSpotFor =
  (server: ServerProps): DeviceSpotOf =>
  (track) =>
    resumeAtOf({
      songs: useSongProgress.getState().songs,
      serverId: server.serverId,
      trackId: track.id,
    })
