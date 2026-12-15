import { type PlaybackMode, SESSION_EVENTS, SESSION_PHASES, hasWayBelow } from '@raven/core'
import { type RefObject, useRef } from 'react'

import { DEVICE_PLATFORM } from '@/platform/devicePlatform'
import {
  type AudioHearing,
  type HeardAudio,
  hearAudio,
  isAudioDropped,
} from '@/player/droppedAudio'
import { type PictureHearing, type PictureWatch, watchPicture } from '@/player/missingPicture'
import type { PlaybackSession, usePlaybackSession } from '@/player/usePlaybackSession'

type UseStepDownWatchProps = {
  state: PlaybackSession
  dispatch: ReturnType<typeof usePlaybackSession>['dispatch']
  mode: PlaybackMode | null
  // The asked audio track's place among the player's, while the file plays as it is.
  audioPlace: number | null
  // Where the video is, in seconds, as the player last said.
  position: RefObject<number>
}

/**
 * The failures a player keeps quiet about, heard from its events: a play with a way left below
 * steps down when it did.
 */
export const useStepDownWatch = ({
  state,
  dispatch,
  mode,
  audioPlace,
  position,
}: UseStepDownWatchProps) => {
  const canStepDown = state.phase === SESSION_PHASES.playing && hasWayBelow(state)

  /**
   * ExoPlayer may play the original without the audio asked for, saying nothing: once the pick
   * has settled, a play with a way left below steps down when it did.
   */
  const heardAudio = useRef<HeardAudio | null>(null)
  const hear = (hearing: AudioHearing) => {
    const { heard, toJudge } = hearAudio({
      heard: heardAudio.current,
      hearing,
      canJudge: canStepDown,
    })
    heardAudio.current = heard
    if (toJudge === null) return
    if (isAudioDropped({ platform: DEVICE_PLATFORM, mode, place: audioPlace, reported: toJudge })) {
      dispatch({ type: SESSION_EVENTS.failed, attempt: hearing.attempt, at: position.current })
    }
  }

  /**
   * AVPlayer may play a file's sound without its picture, saying nothing (HEVC under `hev1`): a
   * direct play with a way left below steps down once its clock has run with nothing drawn.
   */
  const watchedPicture = useRef<PictureWatch | null>(null)
  const seePicture = (hearing: PictureHearing) => {
    const { watch, isMissing } = watchPicture({
      watch: watchedPicture.current,
      hearing,
      platform: DEVICE_PLATFORM,
      mode,
    })
    watchedPicture.current = watch
    if (!isMissing || !canStepDown) return
    dispatch({ type: SESSION_EVENTS.failed, attempt: hearing.attempt, at: position.current })
  }

  return { hear, seePicture }
}
