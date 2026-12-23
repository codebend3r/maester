import { STEPS, type Step } from '@raven/core'
import { useEffect, useMemo, useState } from 'react'
import { Animated, Easing, PanResponder } from 'react-native'

import { SWIPE_START } from '@/layouts/slide'
import { type StudioLayoutProps, swipedTo } from '@/layouts/studioKit'
import { useReduceMotion } from '@/stores/reduceMotion'

// How long the page glides into the next studio, or springs back.
const GLIDE_MS = 250

// How much further across than down a finger goes before the page is swiped and not scrolled.
const ACROSS = 1.5

// No step: where the page stands, or springs back to.
const STAYING = 0

type Glide = Step | typeof STAYING

// Where the page stands: which studio, how many steps along it has come, and the step it is on its way to.
type Spot = { studioKey: string; place: number; toward: Glide }

type UseStudioGlideProps = Pick<StudioLayoutProps, 'studio' | 'neighbours' | 'onChange'> & {
  // How wide the page is, one step along. `onChange` must be the same function each render, or a drag is cut short.
  width: number
}

/**
 * Carries a studio's page to the ones either side of it: with the finger while it drags, then
 * gliding on into the next past a short way or springing back, and the same glide for a button's
 * press. It moves at once when the system asks for less motion. `place` counts the steps the
 * page has come, so each studio is drawn at its own place along the way and none of them moves
 * as the page's studio changes.
 */
export const useStudioGlide = ({ studio, neighbours, onChange, width }: UseStudioGlideProps) => {
  const isReduced = useReduceMotion((motion) => motion.isReduced)
  const { studioKey } = studio
  const [spot, setSpot] = useState<Spot>({ studioKey, place: 0, toward: STAYING })
  const [isSwiping, setSwiping] = useState(false)
  const [position] = useState(() => new Animated.Value(0))
  if (spot.studioKey !== studioKey) {
    // The studio glided to is the page's own now: the same pane, become the middle one.
    setSpot({ studioKey, place: spot.place + spot.toward, toward: STAYING })
  }
  const { place } = spot
  useEffect(() => {
    position.setValue(place)
  }, [place, position])

  // Keys and numbers alone, which stay the same through a drag though the studios are read again under it.
  const previous = neighbours?.previous.studioKey ?? null
  const next = neighbours?.next.studioKey ?? null
  const { glideTo, handlers } = useMemo(() => {
    const arrive = (step: Glide) => {
      const reached = step === STEPS.next ? next : previous
      if (step === STAYING || reached === null) return
      setSpot((was) => ({ ...was, toward: step }))
      onChange(reached)
    }
    const glide = (step: Glide) => {
      if (isReduced) {
        position.setValue(place)
        arrive(step)
        return
      }
      Animated.timing(position, {
        toValue: place + step,
        duration: GLIDE_MS,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (finished) arrive(step)
      })
    }
    const { panHandlers } = PanResponder.create({
      onMoveShouldSetPanResponder: (_, { dx, dy }) =>
        next !== null && Math.abs(dx) > SWIPE_START && Math.abs(dx) > Math.abs(dy) * ACROSS,
      onPanResponderGrant: () => setSwiping(true),
      onPanResponderMove: (_, { dx }) => {
        // With less motion asked for, the page stays put under the finger and changes as it lifts.
        if (!isReduced) position.setValue(place - dx / width)
      },
      onPanResponderRelease: (_, { dx }) => {
        setSwiping(false)
        glide(swipedTo(dx) ?? STAYING)
      },
      onPanResponderTerminate: () => {
        setSwiping(false)
        glide(STAYING)
      },
      onPanResponderTerminationRequest: () => false,
    })
    return { glideTo: glide, handlers: panHandlers }
  }, [previous, next, onChange, isReduced, place, position, width])

  return {
    place,
    isSwiping,
    /**
     * How far across the studio at `at` stands, in points. Each moves by itself rather than all
     * on one strip: Android hides from TalkBack whatever is laid out past its parent's edge,
     * even once the parent has slid it into view.
     */
    offsetOf: (at: number) =>
      position.interpolate({ inputRange: [at - 1, at], outputRange: [width, 0] }),
    glideTo,
    handlers,
  }
}
