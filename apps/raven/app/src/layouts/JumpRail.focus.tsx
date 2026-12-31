import { JUMP_SCALE_LABELS, type JumpScale } from '@raven/core'
import { REMOTE_KEYS, pressedKeyOf } from '@raven/native/headless'
import { type ComponentRef, useEffect, useMemo, useRef, useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'

import { FocusBand } from '@/layouts/FocusBand'
import { Text } from '@/layouts/Text'
import { REMOTE_SWIPES } from '@/layouts/focus'
import { RAIL_WIDTH } from '@/layouts/gridSizes.focus'
import { markOfCard, markStartsOf } from '@/layouts/jumpRail'
import { useRemote } from '@/layouts/useRemote'
import { useGridFocus } from '@/stores/gridFocus'
import { TV_SIZES, tvSize } from '@/theme/tvSizes'
import { themedStyles } from '@/theme/useTheme'

// The most a mark stands, so a short scale is not strung out down the whole screen.
const MARK_HEIGHT = tvSize(44)

// The chip over the mark in use: small at rest, larger while the remote is on the rail.
const CHIP_HEIGHTS = { rest: tvSize(36), focused: tvSize(50) } as const

/**
 * How long the remote may be on no mark before it has left the rail: it leaves one mark before it
 * reaches the next, and the rail must not draw itself at rest in between.
 */
const LEAVE_MS = 60

type JumpRailProps = {
  jump: JumpScale
  // Each card's place in the grid, by its key.
  places: ReadonlyMap<string, number>
  // The remote moved to a mark: brings its first card into view, the remote staying on the rail.
  onPreview: (keys: ReadonlySet<string>) => void
  // A mark was pressed: moves the remote to its first card.
  onJump: (keys: ReadonlySet<string>) => void
  // Left was pressed: moves the remote back to the cards.
  onLeave: () => void
}

type RailFocus = {
  // The mark the remote is on; null while it is off the rail.
  on: string | null
  enter: (mark: string) => void
  leave: () => void
}

const useRailFocus = (): RailFocus => {
  const [on, setOn] = useState<string | null>(null)
  const leaving = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [stay] = useState(() => () => {
    if (leaving.current !== null) clearTimeout(leaving.current)
    leaving.current = null
  })
  useEffect(() => stay, [stay])
  return {
    on,
    enter: (mark) => {
      stay()
      setOn(mark)
    },
    leave: () => {
      stay()
      leaving.current = setTimeout(() => setOn(null), LEAVE_MS)
    },
  }
}

/**
 * A listing's jump marks down the right of the cards, all of them in view at once: letters, months
 * and years or years alone, as the listing is sorted. Right from the last column lands on the mark
 * the card stands under. Up and Down move a mark at a time and the cards follow; Left or a press
 * goes to the card. A mark no card is under is drawn faint and passed over.
 */
export const JumpRail = ({ jump, places, onPreview, onJump, onLeave }: JumpRailProps) => {
  const styles = useStyles()
  const card = useGridFocus((state) => state.card?.key ?? null)
  const [height, setHeight] = useState(0)
  const [landing, setLanding] = useState<ComponentRef<typeof Pressable> | null>(null)
  const { on, enter, leave } = useRailFocus()
  useRemote((event) => {
    if (on === null) return
    if (pressedKeyOf(event) === REMOTE_KEYS.left || event.eventType === REMOTE_SWIPES.left) {
      onLeave()
    }
  })

  const isFocused = on !== null
  const starts = useMemo(() => markStartsOf({ jump, places }), [jump, places])
  const current = on ?? markOfCard({ jump, places, starts, card })
  const at = jump.marks.findIndex(({ key }) => key === current)
  const unitHeight = jump.unit === null ? 0 : MARK_HEIGHT
  const markHeight = Math.min(MARK_HEIGHT, (height - unitHeight) / jump.marks.length)
  const chipHeight = isFocused ? CHIP_HEIGHTS.focused : CHIP_HEIGHTS.rest
  const middle = unitHeight + (at + 0.5) * markHeight
  const chipTop = Math.max(0, Math.min(height - chipHeight, middle - chipHeight / 2))
  return (
    <View
      accessibilityLabel={JUMP_SCALE_LABELS[jump.field]}
      onLayout={({ nativeEvent }) => setHeight(nativeEvent.layout.height)}
      style={styles.rail}
    >
      <FocusBand isColumn isHoldingLeft landing={landing}>
        {/* Every mark has to fit the screen's height, so none grows with the system's text size. */}
        {jump.unit !== null && (
          <View style={[styles.mark, { height: unitHeight }]}>
            <Text allowFontScaling={false} style={styles.unit}>
              {jump.unit}
            </Text>
          </View>
        )}
        {jump.marks.map((mark) => {
          const keys = jump.entries.get(mark.key)
          const isCurrent = mark.key === current
          return (
            <Pressable
              key={mark.key}
              ref={isCurrent ? setLanding : undefined}
              accessibilityLabel={mark.name}
              accessibilityRole="button"
              accessibilityState={{ disabled: keys === undefined, selected: isCurrent }}
              disabled={keys === undefined}
              focusable={keys !== undefined}
              onBlur={leave}
              onFocus={() => {
                enter(mark.key)
                if (isFocused && keys !== undefined) onPreview(keys)
              }}
              onPress={() => keys !== undefined && onJump(keys)}
              style={[styles.mark, { height: markHeight }]}
            >
              <Text
                allowFontScaling={false}
                numberOfLines={1}
                style={[
                  styles.label,
                  isFocused && styles.awake,
                  keys === undefined && styles.empty,
                  isCurrent && styles.covered,
                ]}
              >
                {mark.label}
              </Text>
            </Pressable>
          )
        })}
      </FocusBand>
      {at !== -1 && height > 0 && (
        <View pointerEvents="none" style={[styles.chipRow, { top: chipTop, height: chipHeight }]}>
          <View style={[styles.chip, isFocused && styles.chipFocused]}>
            <Text
              allowFontScaling={false}
              numberOfLines={1}
              style={[styles.chipLabel, isFocused && styles.chipLabelFocused]}
            >
              {jump.marks[at]?.label ?? ''}
            </Text>
          </View>
        </View>
      )}
    </View>
  )
}

const useStyles = themedStyles((colours) =>
  StyleSheet.create({
    rail: { flex: 1, width: RAIL_WIDTH },
    unit: { color: colours.muted, fontSize: tvSize(20) },
    mark: { alignItems: 'center', justifyContent: 'center' },
    label: { color: colours.muted, fontSize: tvSize(23), fontWeight: '600' },
    awake: { color: colours.text },
    empty: { opacity: 0.35 },
    // The chip over it says the mark's label.
    covered: { opacity: 0 },
    chipRow: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
    chip: {
      flex: 1,
      justifyContent: 'center',
      paddingHorizontal: TV_SIZES.space2,
      borderRadius: TV_SIZES.radius,
      backgroundColor: colours.quiet,
    },
    chipFocused: { backgroundColor: colours.text },
    chipLabel: { color: colours.text, fontSize: tvSize(24), fontWeight: '600' },
    chipLabelFocused: { color: colours.ground, fontSize: tvSize(28) },
  }),
)
