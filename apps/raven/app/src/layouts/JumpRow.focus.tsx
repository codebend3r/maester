import { JUMP_SCALE_LABELS, type JumpScale } from '@raven/core'
import { Pressable, ScrollView, StyleSheet } from 'react-native'

import { Text } from '@/layouts/Text'
import { TV_SIZES } from '@/theme/tvSizes'
import { themedStyles } from '@/theme/useTheme'

type JumpRowProps = {
  jump: JumpScale
  onJump: (keys: ReadonlySet<string>) => void
}

/**
 * The web's jump strip as a row the remote moves along, over the cards: each step takes the
 * focus to the first card under it; a step no card is under cannot be reached.
 */
export const JumpRow = ({ jump, onJump }: JumpRowProps) => {
  const styles = useStyles()
  return (
    <ScrollView
      accessibilityLabel={JUMP_SCALE_LABELS[jump.field]}
      contentContainerStyle={styles.jumpRow}
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.jumpScroll}
    >
      {jump.unit !== null && <Text style={styles.unit}>{jump.unit}</Text>}
      {jump.marks.map((mark) => {
        const keys = jump.entries.get(mark.key)
        return (
          <Pressable
            key={mark.key}
            accessibilityLabel={mark.name}
            accessibilityRole="button"
            accessibilityState={{ disabled: keys === undefined }}
            disabled={keys === undefined}
            focusable={keys !== undefined}
            onPress={() => keys !== undefined && onJump(keys)}
            style={({ focused }) => [styles.mark, focused && styles.focused]}
          >
            <Text style={[styles.markLabel, keys === undefined && styles.markEmpty]}>
              {mark.label}
            </Text>
          </Pressable>
        )
      })}
    </ScrollView>
  )
}

const useStyles = themedStyles((colours) =>
  StyleSheet.create({
    /**
     * A horizontal ScrollView grows by default, which would leave the cards below no room.
     * Beside the name and the line, taking the rest of the row and scrolling within it.
     */
    jumpScroll: { flexGrow: 1, flexShrink: 1 },
    jumpRow: { gap: TV_SIZES.space0, paddingVertical: TV_SIZES.space1, alignItems: 'center' },
    unit: { color: colours.muted, fontSize: TV_SIZES.text, paddingRight: TV_SIZES.space1 },
    mark: {
      minWidth: TV_SIZES.controlLarge,
      minHeight: TV_SIZES.controlLarge,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: TV_SIZES.radius,
      borderWidth: TV_SIZES.tvFocusRing,
      borderColor: 'transparent',
    },
    markLabel: { color: colours.muted, fontSize: TV_SIZES.textLg, fontWeight: '600' },
    markEmpty: { color: colours.line },
    focused: { borderColor: colours.text, backgroundColor: colours.quiet },
  }),
)
