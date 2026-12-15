import { type ComponentRef, Fragment, type ReactNode, useMemo, useRef } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'

import { ITEM_RATING_COPY, STATUS_PANEL_COPY } from '@/layouts/copy'
import { pickerLabelOf } from '@/layouts/gridKit'
import {
  ITEM_TEST_IDS,
  type ItemMark,
  type ItemRating,
  MARK_TEST_IDS,
  panelRowsOf,
} from '@/layouts/itemKit'
import { openPickerSheet } from '@/layouts/Picker.touch'
import { panelFrameOf } from '@/layouts/RatingPanel'
import { ratingPickerOf } from '@/layouts/ratingPicker'
import {
  CellFace,
  MarkValue,
  RatingRing,
  cellStylesOf,
  markValueOf,
  restingInksOf,
} from '@/layouts/StatusMark'
import { OPACITIES, type Palette, SIZES } from '@/theme/appTheme'
import { useTheme } from '@/theme/useTheme'

const stylesOf = (colours: Palette) => ({
  ...cellStylesOf({ colours, sizes: SIZES }),
  ...StyleSheet.create({
    panel: { ...panelFrameOf(colours), alignSelf: 'flex-start', borderRadius: SIZES.radiusLg },
    // Across a phone the panel spans the width, its cells equal shares of each line.
    stacked: { alignSelf: 'stretch' },
    row: { flexDirection: 'row' },
    shared: { flex: 1, paddingHorizontal: SIZES.space1 },
    pressed: { opacity: OPACITIES.pressed },
  }),
})

type PanelStyles = ReturnType<typeof stylesOf>

// Where a cell stands in the panel, which says the lines it draws and how wide it is.
type CellPlace = { isFirstInRow: boolean; isFirstRow: boolean; isStacked: boolean }

type PlaceStylesOfProps = { place: CellPlace; styles: PanelStyles }

const placeStylesOf = ({ place, styles }: PlaceStylesOfProps) => [
  styles.cell,
  place.isStacked && styles.shared,
  !place.isFirstInRow && styles.dividedLeft,
  !place.isFirstRow && styles.dividedTop,
]

type RatingCellProps = { rating: ItemRating; place: CellPlace; styles: PanelStyles }

// Your rating: the ring, pressed to open this device's rating picker, a popover at the cell on an iPad.
const RatingCell = ({ rating, place, styles }: RatingCellProps) => {
  const cell = useRef<ComponentRef<typeof View>>(null)
  const colours = useTheme((theme) => theme.palette)
  const inks = restingInksOf(colours)
  const picker = ratingPickerOf(rating)
  return (
    <Pressable
      ref={cell}
      accessibilityLabel={pickerLabelOf(picker)}
      accessibilityRole="button"
      onPress={() => openPickerSheet({ ...picker, anchor: cell })}
      style={({ pressed }) => [placeStylesOf({ place, styles }), pressed && styles.pressed]}
      testID={ITEM_TEST_IDS.rating}
    >
      <CellFace caption={ITEM_RATING_COPY.label} inks={inks} styles={styles}>
        <RatingRing inks={inks} size={SIZES.space5} value={rating.value} />
      </CellFace>
    </Pressable>
  )
}

type MarkCellProps = { mark: ItemMark; place: CellPlace; styles: PanelStyles }

// One of the viewer's marks: its icon and word over its caption, pressed to turn it on or off.
const MarkCell = ({ mark, place, styles }: MarkCellProps) => {
  const colours = useTheme((theme) => theme.palette)
  const inks = restingInksOf(colours)
  return (
    <Pressable
      accessibilityLabel={mark.label}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: mark.isOn, disabled: mark.isDisabled }}
      accessibilityValue={markValueOf(mark)}
      onPress={mark.onPress}
      style={({ pressed }) => [
        placeStylesOf({ place, styles }),
        mark.isDisabled && styles.disabled,
        pressed && styles.pressed,
      ]}
      testID={MARK_TEST_IDS[mark.kind]}
    >
      <CellFace caption={mark.caption} inks={inks} styles={styles}>
        <MarkValue inks={inks} mark={mark} sizes={SIZES} />
      </CellFace>
    </Pressable>
  )
}

// A cell of the panel, the rating's or one of the marks', drawn once its place among the lines is known.
type PanelCell = { key: string; render: (place: CellPlace) => ReactNode }

type StatusPanelProps = {
  // The account's mark for a title it can rate; null on a page with none.
  rating: ItemRating | null
  marks: readonly ItemMark[]
  // Whether the panel spans a phone's width: three cells share one line, four stand two to a line.
  isStacked: boolean
}

/**
 * The viewer's own marks on a title under the thumb, as one framed panel like the scores': Your
 * rating, Watched, a show's Binging and Favourite, each its value over its caption, divided by
 * hairlines and pressed to change it. Nothing on a page with no mark.
 */
export const TouchStatusPanel = ({ rating, marks, isStacked }: StatusPanelProps) => {
  const colours = useTheme((theme) => theme.palette)
  const styles = useMemo(() => stylesOf(colours), [colours])
  const cells: PanelCell[] = [
    ...(rating === null
      ? []
      : [
          {
            key: ITEM_TEST_IDS.rating,
            render: (place: CellPlace) => (
              <RatingCell place={place} rating={rating} styles={styles} />
            ),
          },
        ]),
    ...marks.map((mark) => ({
      key: mark.kind,
      render: (place: CellPlace) => <MarkCell mark={mark} place={place} styles={styles} />,
    })),
  ]
  return (
    cells.length > 0 && (
      <View
        accessibilityLabel={STATUS_PANEL_COPY.yours}
        style={[styles.panel, isStacked && styles.stacked]}
      >
        {panelRowsOf({ cells, isStacked }).map((row, rowIndex) => (
          <View key={row.map((cell) => cell.key).join()} style={styles.row}>
            {row.map((cell, index) => (
              <Fragment key={cell.key}>
                {cell.render({ isFirstInRow: index === 0, isFirstRow: rowIndex === 0, isStacked })}
              </Fragment>
            ))}
          </View>
        ))}
      </View>
    )
  )
}
