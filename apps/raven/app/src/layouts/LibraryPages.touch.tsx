import { formatCount } from '@raven/core'
import { Icon } from '@raven/native'
import { type ComponentRef, useRef } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'

import { LIBRARY_CHROME_COPY } from '@/layouts/copy'
import { type GridPage, foldLabelOf } from '@/layouts/gridKit'
import { pillColumnsOf } from '@/layouts/libraryLayout'
import { openFoldSheet } from '@/layouts/Picker.touch'
import { Text } from '@/layouts/Text'
import { OPACITIES, SIZES } from '@/theme/appTheme'
import { APP_ICONS } from '@/theme/icons'
import { themedStyles, useTheme } from '@/theme/useTheme'

// How wide the rail of a library's pages stands down the left of a wide window.
export const RAIL_WIDTH = 240

// The room between the rail and the library beside it.
export const RAIL_GAP = SIZES.space4

// The narrowest a page's pill stands, the web's 10.5rem.
const LEAST_PILL = 168

const PILL_GAP = SIZES.space1

type PageCountProps = Pick<GridPage, 'count'> & {
  // Drawn in the on-accent colour, on the open page's fill.
  isOn: boolean
}

// How many a page holds, in figures that keep their width, where the screen knows.
const PageCount = ({ count, isOn }: PageCountProps) => {
  const styles = useStyles()
  return (
    count !== null && (
      <Text style={[styles.count, isOn && styles.countOn]}>{formatCount(count)}</Text>
    )
  )
}

type PageButtonProps = {
  page: GridPage
  // A pill's width; a rail's row fills the rail.
  width?: number
}

// The way to one of a library's pages: its icon, its name, and how many it holds at the right; the open one filled.
const PageButton = ({ page, width }: PageButtonProps) => {
  const styles = useStyles()
  const palette = useTheme((theme) => theme.palette)
  return (
    <Pressable
      accessibilityLabel={page.label}
      accessibilityRole="button"
      accessibilityState={{ selected: page.isOn }}
      onPress={page.onPress}
      style={({ pressed }) => [
        styles.page,
        width !== undefined && [styles.pill, { width }],
        page.isOn && styles.pageOn,
        pressed && styles.pressed,
      ]}
    >
      <Icon
        colour={page.isOn ? palette.onAccent : palette.text}
        name={page.icon}
        size={SIZES.text}
      />
      <Text numberOfLines={1} style={[styles.pageName, page.isOn && styles.pageNameOn]}>
        {page.name}
      </Text>
      <PageCount count={page.count} isOn={page.isOn} />
    </Pressable>
  )
}

type PageRailProps = {
  pages: readonly GridPage[]
  // The room the rail keeps clear at its left: the gutter and the screen's inset.
  left: number
}

// A library's pages as a rail down the left of a wide window, a row each, fixed while the cards scroll.
export const PageRail = ({ pages, left }: PageRailProps) => {
  const styles = useStyles()
  return (
    <View
      accessibilityLabel={LIBRARY_CHROME_COPY.pages}
      style={[styles.rail, { width: left + RAIL_WIDTH, paddingLeft: left }]}
    >
      {pages.map((page) => (
        <PageButton key={page.key} page={page} />
      ))}
    </View>
  )
}

type PagePillsProps = { pages: readonly GridPage[]; room: number }

// A library's pages as equal pills that wrap onto as many rows as they need, never a row that scrolls.
export const PagePills = ({ pages, room }: PagePillsProps) => {
  const styles = useStyles()
  const { width } = pillColumnsOf({ room, least: LEAST_PILL, gap: PILL_GAP })
  return (
    <View accessibilityLabel={LIBRARY_CHROME_COPY.pages} style={styles.pills}>
      {pages.map((page) => (
        <PageButton key={page.key} page={page} width={width} />
      ))}
    </View>
  )
}

// A page as its line of the picker's sheet, with how many it holds where the screen knows: "All, 1,204".
const sheetWordsOf = ({ name, count }: GridPage): string =>
  count === null ? name : LIBRARY_CHROME_COPY.counted({ name, count: formatCount(count) })

type PagePickerProps = { pages: readonly GridPage[] }

/**
 * A library's pages as one button that fills the row: the open page's icon, name and count, and
 * a chevron. It opens this device's sheet of every page, the open one ticked.
 */
export const PagePicker = ({ pages }: PagePickerProps) => {
  const styles = useStyles()
  const palette = useTheme((theme) => theme.palette)
  const button = useRef<ComponentRef<typeof View>>(null)
  const open = pages.find((page) => page.isOn)
  return (
    open !== undefined && (
      <Pressable
        ref={button}
        accessibilityLabel={foldLabelOf({
          label: LIBRARY_CHROME_COPY.section,
          values: [open.name],
        })}
        accessibilityRole="button"
        onPress={() =>
          openFoldSheet({
            label: LIBRARY_CHROME_COPY.section,
            choices: pages.map((page) => ({
              key: page.key,
              label: sheetWordsOf(page),
              isOn: page.isOn,
              onPress: page.onPress,
            })),
            anchor: button,
          })
        }
        style={({ pressed }) => [styles.page, styles.picker, pressed && styles.pressed]}
      >
        <Icon colour={palette.text} name={open.icon} size={SIZES.text} />
        <Text numberOfLines={1} style={styles.pageName}>
          {open.name}
        </Text>
        <PageCount count={open.count} isOn={false} />
        <Icon colour={palette.muted} name={APP_ICONS.down} size={SIZES.textSm} />
      </Pressable>
    )
  )
}

const useStyles = themedStyles((colours) =>
  StyleSheet.create({
    rail: { gap: SIZES.space0, paddingTop: SIZES.space2 },
    pills: { flexDirection: 'row', flexWrap: 'wrap', gap: PILL_GAP },
    page: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SIZES.space2,
      minHeight: SIZES.fieldHeight,
      paddingHorizontal: SIZES.space3,
      borderRadius: SIZES.radius,
    },
    pill: { borderRadius: SIZES.radiusPill, backgroundColor: colours.quiet },
    pageOn: { backgroundColor: colours.accent },
    picker: { flex: 1, backgroundColor: colours.quiet },
    pageName: { flex: 1, color: colours.text, fontSize: SIZES.textSm, fontWeight: '600' },
    pageNameOn: { color: colours.onAccent },
    count: { color: colours.muted, fontSize: SIZES.textSm, fontVariant: ['tabular-nums'] },
    countOn: { color: colours.onAccent },
    pressed: { opacity: OPACITIES.pressed },
  }),
)
