import { useEffect, useState } from 'react'

import { PLAYHEAD_EVERY_MS } from '@/player/remote'
import { type SeekableVideo, lengthOf } from '@/player/remoteSeek'

// Where the video stands: its time, and its length once known (null before).
export type Playhead = { time: number; duration: number | null }

type TimedVideo = Pick<SeekableVideo, 'currentTime' | 'duration'>

type PlayheadOfProps = {
  video: TimedVideo
  // Whether the video has played to its end, where its time is its length however it last read.
  hasEnded: boolean
}

export const playheadOf = ({ video, hasEnded }: PlayheadOfProps): Playhead => {
  const duration = lengthOf(video)
  return { time: hasEnded && duration !== null ? duration : video.currentTime, duration }
}

type KeptProps = { held: Playhead; now: Playhead }

// The playhead as held while the video has not moved, so a paused one draws nothing again.
const keptOf = ({ held, now }: KeptProps): Playhead =>
  held.time === now.time && held.duration === now.duration ? held : now

/**
 * Where the video stands, looked at twice a second: near enough for the up next countdown and
 * the intro's start, which both wait on it.
 */
export const usePlayhead = ({ video, hasEnded }: PlayheadOfProps): Playhead => {
  const [playhead, setPlayhead] = useState(() => playheadOf({ video, hasEnded }))
  useEffect(() => {
    const look = () => setPlayhead((held) => keptOf({ held, now: playheadOf({ video, hasEnded }) }))
    look()
    const timer = setInterval(look, PLAYHEAD_EVERY_MS)
    return () => clearInterval(timer)
  }, [video, hasEnded])
  return playhead
}
