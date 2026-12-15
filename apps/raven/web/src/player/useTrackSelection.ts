import { useQuery } from '@tanstack/react-query'
import type { ApiClient } from '@raven/core'
import type { TrackSelection } from '@raven/ui'
import { useState } from 'react'
import { preferredAudio, preferredSubtitle } from '@raven/core'
import { playerQueriesFor, usePlayerPrefs } from '@raven/ui/headless'

type UseTrackSelectionProps = {
  mediaId: number
  api: ApiClient
}

/**
 * Which audio and subtitle tracks play. A pick by hand wins over the
 * remembered preferences, and is remembered for the next video.
 */
export const useTrackSelection = ({ mediaId, api }: UseTrackSelectionProps): TrackSelection => {
  const audioLanguage = usePlayerPrefs((prefs) => prefs.audioLanguage)
  const subtitlePrefs = usePlayerPrefs((prefs) => prefs.subtitles)
  const setAudioLanguage = usePlayerPrefs((prefs) => prefs.setAudioLanguage)
  const setSubtitles = usePlayerPrefs((prefs) => prefs.setSubtitles)
  const trackList = useQuery(playerQueriesFor(api).tracks(mediaId))
  const tracks = trackList.data ?? null

  const [audioPick, setAudioPick] = useState<number | null>(null)
  // `{ id: null }` is a pick of Off; null is no pick at all.
  const [subtitlePick, setSubtitlePick] = useState<{ id: string | null } | null>(null)
  const audio = audioPick ?? preferredAudio({ tracks, language: audioLanguage })
  const subtitleId = subtitlePick
    ? subtitlePick.id
    : preferredSubtitle({ tracks, isOn: subtitlePrefs.on, language: subtitlePrefs.language })
  const subtitle = tracks?.subtitles.find((track) => track.id === subtitleId) ?? null

  const pickSubtitle = (id: string | null) => {
    setSubtitlePick({ id })
    const track = tracks?.subtitles.find((candidate) => candidate.id === id) ?? null
    setSubtitles({
      on: id != null,
      language: track === null ? subtitlePrefs.language : track.language,
    })
  }

  return {
    tracks,
    tracksFailed: trackList.isError,
    tracksPending: trackList.isPending,
    audio,
    isDefaultAudio: audio == null || audio === (tracks?.defaultAudio ?? null),
    subtitle,
    isWaitingForTracks: audioLanguage != null && trackList.isPending && audioPick == null,
    shouldPlayPickedAudio: false,
    pickAudio: (index) => {
      setAudioPick(index)
      setAudioLanguage(tracks?.audio.find((track) => track.index === index)?.language ?? null)
    },
    pickSubtitle,
  }
}
