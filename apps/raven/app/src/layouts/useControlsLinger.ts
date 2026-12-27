import { usePlayerPrefs } from '@raven/ui/headless'
import { useEffect, useState } from 'react'
import { Animated } from 'react-native'

import { useReduceMotion } from '@/stores/reduceMotion'

// How long the controls take to fade, where motion is allowed.
const FADE_MS = 200

type UseFadeProps = { isVisible: boolean; isReduced: boolean }

/**
 * The controls' opacity, and whether they are drawn: they fade in as they appear and are drawn
 * until they have faded out, or appear and go at once when the system asks for less motion.
 */
const useFade = ({ isVisible, isReduced }: UseFadeProps) => {
  const [opacity] = useState(() => new Animated.Value(isVisible ? 1 : 0))
  // Where the last fade came to rest: the controls stay drawn while one runs out from it.
  const [hasRestedVisible, setRestedVisible] = useState(isVisible)
  useEffect(() => {
    const toValue = isVisible ? 1 : 0
    if (isReduced) {
      opacity.setValue(toValue)
      return undefined
    }
    const fade = Animated.timing(opacity, { toValue, duration: FADE_MS, useNativeDriver: true })
    fade.start(({ finished }) => {
      if (finished) setRestedVisible(isVisible)
    })
    return () => fade.stop()
  }, [isVisible, isReduced, opacity])
  return { opacity, isDrawn: isVisible || (!isReduced && hasRestedVisible) }
}

type UseControlsLingerProps = {
  // Whether the controls may fade: whenever there is a video to drive, playing, paused or ended.
  canFade: boolean
  // Whether something holds them up while it plays, as a picker's open list or Skip intro's first seconds do; a hold brings them back.
  isHeld?: boolean
}

/**
 * What raven's player controls share on every platform that draws its own: they fade once the
 * video has gone untouched for the viewer's linger (the player preferences'
 * `controlsLingerSeconds`) while they `canFade`, and come back on `show`;
 * `hide` sends them away before the linger is up. `stir` starts the linger again without changing
 * them, for a touch on a control. They fade over
 * `FADE_MS`, or go at once when the system asks for less motion, and `isDrawn` says whether
 * there is still something to draw while a fade runs out. `clear` takes them off with no fade and
 * keeps them off, whatever holds them up, until `uncover`: for a finger held on the picture.
 */
export const useControlsLinger = ({ canFade, isHeld = false }: UseControlsLingerProps) => {
  const lingerSeconds = usePlayerPrefs((prefs) => prefs.controlsLingerSeconds)
  const isReduced = useReduceMotion((state) => state.isReduced)
  const [isShown, setShown] = useState(true)
  const [stirredAt, setStirredAt] = useState(() => Date.now())
  const [isCleared, setCleared] = useState(false)
  const isVisible = !isCleared && (isShown || !canFade || isHeld)
  const { opacity, isDrawn } = useFade({ isVisible, isReduced })

  useEffect(() => {
    if (!isShown || !canFade || isHeld) return undefined
    const left = Math.max(0, stirredAt + lingerSeconds * 1000 - Date.now())
    const timer = setTimeout(() => setShown(false), left)
    return () => clearTimeout(timer)
  }, [isShown, canFade, isHeld, lingerSeconds, stirredAt])

  const stir = () => setStirredAt(Date.now())
  const show = () => {
    stir()
    setShown(true)
  }
  const hide = () => setShown(false)
  const clear = () => {
    opacity.setValue(0)
    setShown(false)
    setCleared(true)
  }
  const uncover = () => setCleared(false)

  return { isVisible, isDrawn, opacity, stir, show, hide, clear, uncover }
}
