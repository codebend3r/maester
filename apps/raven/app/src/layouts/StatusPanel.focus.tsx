import { useMemo, useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'

import { ITEM_RATING_COPY, STATUS_PANEL_COPY } from '@/layouts/copy'
import { useOpeningFocus } from '@/layouts/focus'
import { pickerLabelOf } from '@/layouts/gridKit'
import { ITEM_TEST_IDS, type ItemMark, type ItemRating, MARK_TEST_IDS } from '@/layouts/itemKit'
import { panelFrameOf } from '@/layouts/RatingPanel'
import { ratingPickerOf } from '@/layouts/ratingPicker'
import { RatingSheet } from '@/layouts/RatingSheet.focus'
import {
  CellFace,
  type MarkInks,
  MarkValue,
  RatingRing,
  cellStylesOf,
  focusedInksOf,
  markValueOf,
  restingInksOf,
} from '@/layouts/StatusMark'
import type { Palette } from '@/theme/appTheme'
import { TV_SIZES } from '@/theme/tvSizes'
import { useTheme } from '@/theme/useTheme'

const stylesOf = (colours: Palette) => ({
  ...cellStylesOf({ colours, sizes: TV_SIZES }),
  ...StyleSheet.create({
    panel: {
      ...panelFrameOf(colours),
      flexDirection: 'row',
      borderRadius: TV_SIZES.radiusLg,
    },
    // The cell the remote is on: filled light, its words in the ground's dark ink.
    focused: { backgroundColor: colours.text },
  }),
})

type PanelStyles = ReturnType<typeof stylesOf>

// A cell's inks: the theme's at rest, dark on the light fill while the remote is on it.
type CellInks = { resting: MarkInks; focused: MarkInks }

type RatingCellProps = { rating: ItemRating; inks: CellInks; styles: PanelStyles }

// Your rating: the ring, selected to open the sheet the title is rated in.
const RatingCell = ({ rating, inks, styles }: RatingCellProps) => {
  const { settle } = useOpeningFocus()
  const [isOpen, setOpen] = useState(false)
  return (
    <>
      <Pressable
        accessibilityLabel={pickerLabelOf(ratingPickerOf(rating))}
        accessibilityRole="button"
        onFocus={settle}
        onPress={() => setOpen(true)}
        style={({ focused }) => [styles.cell, focused && styles.focused]}
        testID={ITEM_TEST_IDS.rating}
      >
        {({ focused }) => {
          const worn = focused ? inks.focused : inks.resting
          return (
            <CellFace caption={ITEM_RATING_COPY.label} inks={worn} styles={styles}>
              <RatingRing inks={worn} size={TV_SIZES.space5} value={rating.value} />
            </CellFace>
          )
        }}
      </Pressable>
      {isOpen && <RatingSheet onClose={() => setOpen(false)} rating={rating} />}
    </>
  )
}

type MarkCellProps = {
  mark: ItemMark
  // Whether a cell stands before it, which it draws its hairline against.
  isDivided: boolean
  inks: CellInks
  styles: PanelStyles
}

// One of the viewer's marks: its icon and word over its caption, selected to turn it on or off.
const MarkCell = ({ mark, isDivided, inks, styles }: MarkCellProps) => {
  const { settle } = useOpeningFocus()
  return (
    <Pressable
      accessibilityLabel={mark.label}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: mark.isOn, disabled: mark.isDisabled }}
      accessibilityValue={markValueOf(mark)}
      onFocus={settle}
      onPress={mark.onPress}
      style={({ focused }) => [
        styles.cell,
        isDivided && styles.dividedLeft,
        mark.isDisabled && styles.disabled,
        focused && styles.focused,
      ]}
      testID={MARK_TEST_IDS[mark.kind]}
    >
      {({ focused }) => {
        const worn = focused ? inks.focused : inks.resting
        return (
          <CellFace caption={mark.caption} inks={worn} styles={styles}>
            <MarkValue inks={worn} mark={mark} sizes={TV_SIZES} />
          </CellFace>
        )
      }}
    </Pressable>
  )
}

type StatusPanelProps = {
  // The account's mark for a title it can rate; null on a page with none.
  rating: ItemRating | null
  marks: readonly ItemMark[]
}

/**
 * The viewer's own marks on a title on a TV, as one framed panel like the scores' and only as
 * wide as its cells: Your rating, Watched, a show's Binging and Favourite, each its value over
 * its caption, divided by hairlines. Each cell is the remote's to land on, filled light while it
 * is, and selected to change the mark. Nothing on a page with no mark.
 */
export const FocusStatusPanel = ({ rating, marks }: StatusPanelProps) => {
  const colours = useTheme((theme) => theme.palette)
  const styles = useMemo(() => stylesOf(colours), [colours])
  const inks = useMemo(
    () => ({ resting: restingInksOf(colours), focused: focusedInksOf(colours) }),
    [colours],
  )
  return (
    (rating !== null || marks.length > 0) && (
      <View accessibilityLabel={STATUS_PANEL_COPY.yours} style={styles.panel}>
        {rating !== null && <RatingCell inks={inks} rating={rating} styles={styles} />}
        {marks.map((mark, index) => (
          <MarkCell
            key={mark.kind}
            inks={inks}
            isDivided={rating !== null || index > 0}
            mark={mark}
            styles={styles}
          />
        ))}
      </View>
    )
  )
}
