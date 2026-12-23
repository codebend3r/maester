import { useEffect } from 'react'
import { Animated, Easing } from 'react-native'

import { useReduceMotion } from '@/stores/reduceMotion'

const EASE_OUT = Easing.bezier(0.2, 0.8, 0.2, 1)

type UseEasedProps = { value: Animated.Value; toValue: number; duration: number }

// Moves `value` to `toValue` over `duration`, or at once when the system asks for less motion.
export const useEased = ({ value, toValue, duration }: UseEasedProps): void => {
  const isReduced = useReduceMotion((state) => state.isReduced)
  useEffect(() => {
    if (isReduced) {
      value.setValue(toValue)
      return undefined
    }
    const animation = Animated.timing(value, {
      toValue,
      duration,
      easing: EASE_OUT,
      useNativeDriver: true,
    })
    animation.start()
    return () => animation.stop()
  }, [value, toValue, duration, isReduced])
}
