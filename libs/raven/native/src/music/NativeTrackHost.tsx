import type { AudioItem } from '@raven/audio'
import { type ApiClient, type Track, type TrackStream, artistNames } from '@raven/core'
import type { DeviceSpotOf } from '@raven/ui/headless'
import { useMemo } from 'react'

import { useNativePlayerHost } from '@/music/useNativePlayerHost'
import type { SourceOutcome } from '@/servers/mediaAccess'
import type { AppServer } from '@/servers/serverList'
import { usePlayedStreams } from '@/stores/playedStreams'

type MusicSession = { server: AppServer; api: ApiClient }

export type NativeTrackSource = {
  load: () => Promise<SourceOutcome>
  stream: TrackStream
}

export type NativeTrackSourceOf = (track: Track) => NativeTrackSource

type NativeTrackHostProps = {
  session: MusicSession
  sourceOf: NativeTrackSourceOf
  deviceSpotOf?: DeviceSpotOf
}

/** Ticketed TV music through the same native player and real audio meter as phones and tablets. */
export const NativeTrackHost = ({ session, sourceOf, deviceSpotOf }: NativeTrackHostProps) => {
  const itemOf = useMemo(() => async (track: Track): Promise<AudioItem> => {
    const source = sourceOf(track)
    const outcome = await source.load()
    if (!outcome.ok) throw new Error(outcome.message)
    usePlayedStreams.getState().heard({ trackId: track.id, stream: source.stream })
    return {
      id: track.id,
      title: track.title,
      artist: artistNames(track),
      album: track.album.title,
      duration: track.duration,
      artworkUri: session.api.albumCoverUrl({ albumId: track.albumId, coverVersion: track.album.coverVersion }),
      uri: outcome.source.uri,
      headers: outcome.source.headers,
    }
  }, [session.api, sourceOf])
  useNativePlayerHost({ api: session.api, itemOf, deviceSpotOf })
  return null
}
