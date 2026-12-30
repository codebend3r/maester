import { type Letter, LETTERS } from '@raven/core'
import { LIBRARY_PAGE_COPY, RAIL_HOLD_MS } from '@raven/wren'
import { useRailScrub } from '@raven/wren-native'
import { useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { type WrenTheme, themedStyles } from '@/theme/wrenTheme'
import { RADIUS, SIZE, SPACE, TYPE } from '@/theme/wrenTokens'

// What a test drives the rail's slide by.
export const INDEX_RAIL_TEST_ID = 'index-rail'

const useStyles = themedStyles(({ colors }: WrenTheme) => ({
  rail: {
    alignItems: 'center',
    justifyContent: 'center',
    position: 'absolute',
    width: SIZE.gutter,
  },
  letter: { alignItems: 'center', flex: 1, justifyContent: 'center' },
  // Its whole line, though a short rail's letters are pressed in less than one.
  letterText: {
    ...TYPE.small,
    color: colors.accentText,
    fontFamily: TYPE.metaStrong.fontFamily,
    minHeight: TYPE.small.lineHeight,
  },
  // The letter held, large beside the rail and level with its own small one, clear of the finger.
  bubble: {
    alignItems: 'center',
    backgroundColor: colors.accent,
    borderRadius: RADIUS.pill,
    height: SIZE.railBubble,
    justifyContent: 'center',
    position: 'absolute',
    right: SIZE.gutter + SPACE.s6,
    top: '50%',
    transform: [{ translateY: -SIZE.railBubble / 2 }],
    width: SIZE.railBubble,
  },
  bubbleText: { ...TYPE.largeTitle, color: colors.accentInk },
}))

type HeldLetterProps = { letter: Letter }

function HeldLetter({ letter }: HeldLetterProps) {
  const styles = useStyles()
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      style={styles.bubble}
    >
      <Text style={styles.bubbleText}>{letter}</Text>
    </View>
  )
}

// Draws every letter where the rail has the room for them, or every second or third on a short one.
const stepOf = (height: number): number =>
  height === 0 ? 1 : Math.ceil((LETTERS.length * TYPE.small.lineHeight) / height)

type IndexRailProps = { onLetter: (letter: Letter) => void; top: number; bottom: number }

/**
 * The A to Z rail down the right edge: a letter pressed jumps the list to the first artist under
 * it. A finger held on it shows its letter large and, slid up or down, takes the list from letter
 * to letter until it lets go. A rail too short to draw them all still answers to every letter.
 */
export function IndexRail({ onLetter, top, bottom }: IndexRailProps) {
  const styles = useStyles()
  const safe = useSafeAreaInsets()
  const [height, setHeight] = useState(0)
  const step = stepOf(height)
  const { held, scrubTo, release } = useRailScrub({ marks: LETTERS, onMark: onLetter })
  const slide = usePanGesture({
    activateAfterLongPress: RAIL_HOLD_MS,
    runOnJS: true,
    testID: INDEX_RAIL_TEST_ID,
    onActivate: ({ y }) => scrubTo({ y, height }),
    onUpdate: ({ y }) => scrubTo({ y, height }),
    onFinalize: release,
  })
  return (
    <GestureDetector gesture={slide}>
      <View
        onLayout={({ nativeEvent }) => setHeight(nativeEvent.layout.height)}
        style={[styles.rail, { top, bottom, right: Math.max(0, safe.right - SIZE.gutter) }]}
      >
        {LETTERS.map((letter, at) => (
          <Pressable
            accessibilityLabel={LIBRARY_PAGE_COPY.jumpTo(letter)}
            accessibilityRole="button"
            hitSlop={{ left: SPACE.s3 }}
            key={letter}
            onPress={() => onLetter(letter)}
            style={styles.letter}
          >
            {at % step === 0 && <Text style={styles.letterText}>{letter}</Text>}
            {letter === held && <HeldLetter letter={letter} />}
          </Pressable>
        ))}
      </View>
    </GestureDetector>
  )
}
