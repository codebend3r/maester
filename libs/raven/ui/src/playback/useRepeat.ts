import { PLAY_REPEATS, type PlayRepeat } from '@raven/core'
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { lastSecondsRun } from '@/lib/upNextCountdown'
import { usePlayerPrefs } from '@/stores/playerPrefs'

type UseRepeatProps = {
  hasEnded: boolean
  // Plays the video again from its start.
  restart: () => void
  // Heard as the video starts again, with the setting it repeated under.
  onRestarted: (repeat: PlayRepeat) => void
}

/**
 * Whether the video plays again when it ends. Once plays it one more time and turns itself off;
 * Always keeps going. The state is this player's own, and one mount is one title, so another
 * video starts with Repeat off.
 */
export const useRepeat = ({ hasEnded, restart, onRestarted }: UseRepeatProps) => {
  const [repeat, setRepeat] = useState<PlayRepeat>(PLAY_REPEATS.off)
  const wasEnded = useRef(false)
  const playAgain = useEffectEvent(() => {
    if (repeat === PLAY_REPEATS.off) return
    if (repeat === PLAY_REPEATS.once) setRepeat(PLAY_REPEATS.off)
    restart()
    onRestarted(repeat)
  })
  useEffect(() => {
    if (hasEnded && !wasEnded.current) playAgain()
    wasEnded.current = hasEnded
  }, [hasEnded])
  return { repeat, setRepeat, isRepeating: repeat !== PLAY_REPEATS.off }
}

type UseRepeatCountdownProps = { isRepeating: boolean; time: number; duration: number | null }

/**
 * How far the video's last seconds have run, 0 to 1, while it is to play again; null otherwise.
 * As long as the countdown to what is up next, but always to the very end: a repeat plays the
 * credits too.
 */
export const useRepeatCountdown = ({
  isRepeating,
  time,
  duration,
}: UseRepeatCountdownProps): number | null => {
  const seconds = usePlayerPrefs((prefs) => prefs.autoplayCountdownSeconds)
  return isRepeating ? lastSecondsRun({ time, duration, seconds }) : null
}
