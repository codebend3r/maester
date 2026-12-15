import {
  type MediaItem,
  type MediaTracks,
  PICTURE_SUBTITLES,
  PLAYBACK_MODES,
  type PlaybackMode,
  SESSION_EVENTS,
  type SESSION_PHASES,
  type SubtitleTrack,
  isPictureSubtitle,
  preferredSubtitle,
} from '@raven/core'
import { usePlayerPrefs } from '@raven/ui/headless'
import { type RefObject, useState } from 'react'

import { canDrawPictureSubtitles, shouldDrawCaptions } from '@/layouts'
import {
  type PictureWays,
  SUBTITLE_CHOICES,
  picturesFor,
  subtitleOptionsOf,
} from '@/player/playerTracks'
import { pickedQualityOf, qualityOptionsOf } from '@/player/qualityOptions'
import type { PlaybackSession, usePlaybackSession } from '@/player/usePlaybackSession'

// The ladder while it still has a way to play.
type PlaybackLadder = Exclude<PlaybackSession, { phase: typeof SESSION_PHASES.failed }>

type BurnForProps = { track: SubtitleTrack | null; ways: PictureWays }

// The track to burn in for `track` to show under `ways`, or null when it shows without a burn.
const burnFor = ({ track, ways }: BurnForProps): string | null =>
  track !== null &&
  isPictureSubtitle(track) &&
  picturesFor({ track, ...ways }) === PICTURE_SUBTITLES.burned
    ? track.id
    : null

type UsePlayerPicksProps = {
  media: MediaItem
  tracks: MediaTracks | null
  mode: PlaybackMode | null
  ladder: PlaybackLadder | null
  dispatch: ReturnType<typeof usePlaybackSession>['dispatch']
  // Where the video is, in seconds, as the player last said: a pick plays on from there.
  position: RefObject<number>
  // The server's height cap, which the sizes offered keep under.
  maxHeight: number
}

/**
 * The viewer's picks of audio, subtitles and quality: each kept in the player preferences where
 * the web keeps it, and handed to the session, which plays on from the spot the way it asks.
 */
export const usePlayerPicks = ({
  media,
  tracks,
  mode,
  ladder,
  dispatch,
  position,
  maxHeight,
}: UsePlayerPicksProps) => {
  const subtitlePrefs = usePlayerPrefs((prefs) => prefs.subtitles)
  const setAudioLanguage = usePlayerPrefs((prefs) => prefs.setAudioLanguage)
  const setSubtitles = usePlayerPrefs((prefs) => prefs.setSubtitles)
  const [subtitle, setSubtitle] = useState(() =>
    preferredSubtitle({ tracks, isOn: subtitlePrefs.on, language: subtitlePrefs.language }),
  )
  const burning = ladder?.burn ?? null

  const pickAudio = (key: string) => {
    const track = tracks?.audio.find((each) => String(each.index) === key) ?? null
    if (track === null) return
    setAudioLanguage(track.language)
    dispatch({ type: SESSION_EVENTS.audioPicked, audio: track.index, at: position.current })
  }

  /**
   * The player draws a picture track itself only from the file it plays, and Raven lays over
   * the video only the tracks the server reads into pictures; any other the server burns into
   * a transcode.
   */
  const pictureWays: PictureWays = {
    canDraw: canDrawPictureSubtitles && mode === PLAYBACK_MODES.direct,
    canOverlay: shouldDrawCaptions,
    canBurn: ladder?.modes.includes(PLAYBACK_MODES.transcode) ?? false,
  }
  const pickSubtitle = (key: string) => {
    const id = key === SUBTITLE_CHOICES.off ? null : key
    const track = tracks?.subtitles.find((each) => each.id === id) ?? null
    setSubtitles({ on: id !== null, language: track?.language ?? subtitlePrefs.language })
    setSubtitle(id)
    const burn = burnFor({ track, ways: pictureWays })
    if (burn !== burning) {
      dispatch({ type: SESSION_EVENTS.burnPicked, burn, at: position.current })
    }
  }

  /**
   * Direct play plays the file itself, whatever the plan started with. A size moves the play to
   * the transcode, where only a burn shows a picture track ExoPlayer drew from the file.
   */
  const pickQuality = (key: string) => {
    const quality = pickedQualityOf(key)
    if (quality === null) {
      dispatch({ type: SESSION_EVENTS.directPicked, at: position.current })
      return
    }
    const track = tracks?.subtitles.find((each) => each.id === subtitle) ?? null
    const burn = burning ?? burnFor({ track, ways: { ...pictureWays, canDraw: false } })
    dispatch({ type: SESSION_EVENTS.qualityPicked, quality, burn, at: position.current })
  }

  return {
    subtitle,
    burning,
    pickAudio,
    pickSubtitle,
    pickQuality,
    qualityOptions:
      ladder === null ? [] : qualityOptionsOf({ media, modes: ladder.modes, maxHeight }),
    subtitleOptions: tracks === null ? [] : subtitleOptionsOf({ tracks, ways: pictureWays }),
  }
}
