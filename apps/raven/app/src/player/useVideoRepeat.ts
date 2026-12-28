import { type PlayRepeat, nextPlayRepeat } from '@raven/core'
import { PLAY_REPEAT_COPY, useRepeat, useRepeatCountdown } from '@raven/ui/headless'
import { useState } from 'react'

import type { RepeatControl, RepeatSaid } from '@/layouts/playerKit'

type UseVideoRepeatProps = {
  hasEnded: boolean
  // Plays the video again from its start.
  restart: () => void
  time: number
  duration: number | null
}

type SayProps = Pick<RepeatSaid, 'setting' | 'text'>

/**
 * The web player's Repeat, for raven's own controls: the same hook, stepped by one button
 * through off, once and always, with the words its mark says as it changes and as the video
 * starts again. `isRepeating` holds back whatever would play after the video by itself.
 */
export const useVideoRepeat = ({ hasEnded, restart, time, duration }: UseVideoRepeatProps) => {
  const [said, setSaid] = useState<RepeatSaid | null>(null)
  const say = (words: SayProps) => setSaid((was) => ({ ...words, count: (was?.count ?? 0) + 1 }))
  const { repeat, setRepeat, isRepeating } = useRepeat({
    hasEnded,
    restart,
    onRestarted: (setting) => say({ setting, text: PLAY_REPEAT_COPY.playingAgain }),
  })
  const countdown = useRepeatCountdown({ isRepeating, time, duration })
  const change = (setting: PlayRepeat) => {
    setRepeat(setting)
    say({ setting, text: PLAY_REPEAT_COPY.set[setting] })
  }
  const control: RepeatControl = {
    setting: repeat,
    countdown,
    said,
    onStep: () => change(nextPlayRepeat(repeat)),
  }
  return { control, isRepeating }
}
