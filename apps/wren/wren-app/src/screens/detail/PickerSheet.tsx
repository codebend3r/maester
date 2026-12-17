import type { ReactNode } from 'react'
import { ScrollView, Text, View, useWindowDimensions } from 'react-native'

import { LoadingMark } from '@/components/LoadingMark'
import { type WrenTheme, themedStyles, useFormFactor } from '@/theme/wrenTheme'
import { FORM_FACTORS, RADIUS, SPACE, TYPE, type FormFactor } from '@/theme/wrenTokens'
import { tileWidthOf } from '@/ui/tileWidth'

/**
 * What an owner's picker sheets share, an artist's background's and an album's cover's: the
 * scrolling body under the sheet's head with its note, the grid's tile width, the badge on the
 * option worn, and the words that stand in for the grid while it loads or after it failed.
 */

// How many options a row of the grid holds on each form factor.
const PICKER_COLUMNS = {
  [FORM_FACTORS.phone]: 2,
  [FORM_FACTORS.tablet]: 4,
} as const satisfies Record<FormFactor, number>

// The room each side of the grid: the sheet's padding and the body's.
const SHEET_SIDES = SPACE.s2 + SPACE.s3

// The share of the window's height the grid may take before it scrolls.
const GRID_HEIGHT_SHARE = 0.55

export const usePickerStyles = themedStyles(({ colors }: WrenTheme) => ({
  body: { gap: SPACE.s3, paddingHorizontal: SPACE.s3, paddingTop: SPACE.s3 },
  note: { ...TYPE.meta, color: colors.text2 },
  grid: { columnGap: SPACE.s3, flexDirection: 'row', flexWrap: 'wrap', rowGap: SPACE.s3 },
  badge: {
    backgroundColor: colors.accentText,
    borderRadius: RADIUS.pill,
    bottom: SPACE.s2,
    left: SPACE.s2,
    paddingHorizontal: SPACE.s2,
    paddingVertical: SPACE.s1,
    position: 'absolute',
  },
  badgeText: { ...TYPE.actionLabel, color: colors.bg },
  message: { alignItems: 'center', gap: SPACE.s3, paddingVertical: SPACE.s6 },
  messageText: { ...TYPE.body, color: colors.text2, textAlign: 'center' },
}))

// Each option's width, as many to a row as the form factor holds across the sheet.
export const usePickerTileWidth = (): number => {
  const { width } = useWindowDimensions()
  const columns = PICKER_COLUMNS[useFormFactor()]
  return tileWidthOf({ width: width - 2 * SHEET_SIDES, columns, gap: SPACE.s3 })
}

type PickerBodyProps = {
  // What the picker sets, said above the grid.
  note: string
  children: ReactNode
}

// The sheet's body: the note over the grid, scrolling once it is taller than its share of the window.
export function PickerBody({ note, children }: PickerBodyProps) {
  const styles = usePickerStyles()
  const { height } = useWindowDimensions()
  return (
    <ScrollView style={{ maxHeight: height * GRID_HEIGHT_SHARE }}>
      <View style={styles.body}>
        <Text style={styles.note}>{note}</Text>
        {children}
      </View>
    </ScrollView>
  )
}

type PickerTextProps = { text: string }

// Said in place of the grid: there is nothing to pick, or the server did not answer.
export function PickerMessage({ text }: PickerTextProps) {
  const styles = usePickerStyles()
  return (
    <View style={styles.message}>
      <Text style={styles.messageText}>{text}</Text>
    </View>
  )
}

// The options are on their way.
export function PickerLoading({ text }: PickerTextProps) {
  const styles = usePickerStyles()
  return (
    <View style={styles.message}>
      <LoadingMark label={text} />
    </View>
  )
}

// Said over the option worn.
export function WornBadge({ text }: PickerTextProps) {
  const styles = usePickerStyles()
  return (
    <View style={styles.badge}>
      <Text style={styles.badgeText}>{text}</Text>
    </View>
  )
}
