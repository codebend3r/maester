import { useEffect, useState } from 'react'
import { Animated, Easing, StyleSheet, View } from 'react-native'

import { Text } from '@/layouts/Text'
import { useReduceMotion } from '@/stores/reduceMotion'
import { translucent } from '@/theme/translucent'
import { themedStyles } from '@/theme/useTheme'

// The pill's wash and edge, as shares of the theme's live green over its ground.
const ALPHA = { wash: 0.12, edge: 0.38 } as const

// Its sides' padding as a share of its height, and its dot and gap as a share of its type.
const PADDING = 0.38
const DOT = 0.6

// How far the dot fades and back, and how long one way takes.
const FADED = 0.35
const FADE_MS = 1000

// How much larger the device's own text size may draw the words, so the header's buttons keep their room.
const MOST_SCALE = 1.3

type LiveDotProps = { size: number }

// The dot that says something is going on right now, breathing unless the system asks for less motion.
const LiveDot = ({ size }: LiveDotProps) => {
  const styles = useStyles()
  const isReduced = useReduceMotion((motion) => motion.isReduced)
  const [opacity] = useState(() => new Animated.Value(1))
  useEffect(() => {
    if (isReduced) return undefined
    const fadeTo = (toValue: number) =>
      Animated.timing(opacity, {
        toValue,
        duration: FADE_MS,
        easing: Easing.inOut(Easing.ease),
        useNativeDriver: true,
      })
    const breathing = Animated.loop(Animated.sequence([fadeTo(FADED), fadeTo(1)]))
    breathing.start()
    return () => {
      breathing.stop()
      opacity.setValue(1)
    }
  }, [isReduced, opacity])
  return (
    <Animated.View
      style={[styles.dot, { width: size, height: size, borderRadius: size / 2, opacity }]}
    />
  )
}

// The pill's own lengths: its height, its type, and the edge it wears, thicker on a TV to show focus.
type PillSizes = { height: number; type: number; edge: number }

type StreamingPillFaceProps = {
  words: string
  sizes: PillSizes
  // Drawn over a picture, on the player's dark glass so the words stay readable.
  isOverPicture: boolean
  isFocused?: boolean
}

/**
 * The pill saying how many people are streaming, as every header draws it: a dot and its words
 * on a wash of the live green, over a ground of its own so it reads on a picture too. The button
 * round it carries the label and the press.
 */
export const StreamingPillFace = ({
  words,
  sizes: { height, type, edge },
  isOverPicture,
  isFocused = false,
}: StreamingPillFaceProps) => {
  const styles = useStyles({ isOverPicture })
  const gap = Math.round(type * DOT)
  return (
    <View style={[styles.ground, { borderRadius: height }]}>
      <View
        style={[
          styles.pill,
          {
            minHeight: height,
            gap,
            paddingHorizontal: Math.round(height * PADDING),
            borderRadius: height,
            borderWidth: edge,
          },
          isFocused && styles.focused,
        ]}
      >
        <LiveDot size={gap} />
        <Text
          maxFontSizeMultiplier={MOST_SCALE}
          numberOfLines={1}
          style={[styles.words, { fontSize: type }]}
        >
          {words}
        </Text>
      </View>
    </View>
  )
}

const useStyles = themedStyles((colours) =>
  StyleSheet.create({
    ground: { backgroundColor: colours.raised, overflow: 'hidden' },
    pill: {
      flexDirection: 'row',
      alignItems: 'center',
      borderColor: translucent({ colour: colours.live, alpha: ALPHA.edge }),
      backgroundColor: translucent({ colour: colours.live, alpha: ALPHA.wash }),
    },
    focused: { borderColor: colours.text },
    dot: { backgroundColor: colours.live },
    words: { color: colours.text, fontWeight: '600', fontVariant: ['tabular-nums'] },
  }),
)
