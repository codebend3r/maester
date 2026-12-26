import { type ComponentRef, type ComponentType, useRef } from 'react'
import { Pressable, ScrollView, StyleSheet, View } from 'react-native'

import { Icon } from '@raven/native'
import { FocusBand } from '@/layouts/FocusBand'
import { useOpenerFocus } from '@/layouts/focus'
import { CARD_LAYOUTS } from '@/layouts/gridKit'
import type { CardsFrameProps } from '@/layouts/gridScaffold'
import { GROWTH_ROOM } from '@/layouts/gridSizes.focus'
import { SEE_ALL } from '@/layouts/shelfKit'
import { Text, TEXT_VARIANTS } from '@/layouts/Text'
import { LINE_RATIO } from '@/layouts/textHeights'
import { SCROLL_AXES, useScrollWindow } from '@/layouts/useScrollWindow'
import { APP_ICONS } from '@/theme/icons'
import { TV_GUTTER, TV_SIZES } from '@/theme/tvSizes'
import { themedStyles, useTheme } from '@/theme/useTheme'

type SectionHeadingProps = {
  title: string
  // What it says aloud: "See all: New and upcoming movies".
  label: string
  // Where it sits on its screen, unique there.
  place: string
  height: number
  isPreferred: boolean
  onFocused: () => void
  onPress: () => void
}

/**
 * The heading of a section with a page of its own, the remote's to press: it opens the page, and
 * takes the focus back when that page goes back. A band the width of the screen, so Up from any
 * card of the row under it lands on it.
 */
export const SectionHeading = ({
  title,
  label,
  place,
  height,
  isPreferred,
  onFocused,
  onPress,
}: SectionHeadingProps) => {
  const styles = useStyles()
  const text = useTheme((theme) => theme.palette.text)
  const view = useRef<ComponentRef<typeof Pressable>>(null)
  const { remember } = useOpenerFocus({ place, view })
  return (
    <FocusBand>
      <View style={[styles.headingRow, { height }]}>
        <Pressable
          ref={view}
          accessibilityLabel={label}
          accessibilityRole="link"
          hasTVPreferredFocus={isPreferred}
          onFocus={onFocused}
          onPress={() => {
            remember()
            onPress()
          }}
          style={({ focused }) => [styles.heading, focused && styles.focused]}
        >
          <Text variant={TEXT_VARIANTS.display} numberOfLines={1} style={styles.title}>
            {title}
          </Text>
          <Text style={styles.seeAll}>{SEE_ALL}</Text>
          <Icon colour={text} name={APP_ICONS.next} size={TV_SIZES.text} />
        </Pressable>
      </View>
    </FocusBand>
  )
}

// A run of cards stands in a row of its own; a run of rows or panels keeps less room for the focus.
const RunFrame = ({ layout, gap, height, children }: CardsFrameProps) => {
  const styles = useStyles()
  return (
    <View style={[styles.cards, layout !== CARD_LAYOUTS.cards && styles.rowCards, { gap, height }]}>
      {children}
    </View>
  )
}

// How many cards a shelf draws at first, more than the screen is wide, and how many more as it nears its end.
const CARD_WINDOW = { first: 10, step: 4 } as const

/**
 * The first titles of a section with a page of its own: one row that runs off the screen's edge and
 * scrolls as the remote moves along it, a band the remote comes into on a card, as Home's shelves
 * are.
 */
const ShelfFrame = ({ gap, height, children }: CardsFrameProps) => {
  const styles = useStyles()
  const cardWindow = useScrollWindow({
    ...CARD_WINDOW,
    total: children.length,
    axis: SCROLL_AXES.horizontal,
  })
  return (
    <View style={[styles.shelfSlot, { height }]}>
      <FocusBand>
        <ScrollView
          contentContainerStyle={[styles.shelf, { gap }]}
          horizontal
          onContentSizeChange={cardWindow.onContentSizeChange}
          onLayout={cardWindow.onLayout}
          onScroll={cardWindow.onScroll}
          scrollEventThrottle={100}
          showsHorizontalScrollIndicator={false}
        >
          {children.slice(0, cardWindow.count)}
        </ScrollView>
      </FocusBand>
    </View>
  )
}

// What a run of a TV grid's cards stands in: a row of the grid, or a section's shelf.
const FRAMES = { run: 'run', shelf: 'shelf' } as const

type Frame = (typeof FRAMES)[keyof typeof FRAMES]

const FRAME_VIEWS = {
  [FRAMES.run]: RunFrame,
  [FRAMES.shelf]: ShelfFrame,
} as const satisfies Record<Frame, ComponentType<CardsFrameProps>>

export const FocusCardsFrame = (props: CardsFrameProps) => {
  const FrameView = FRAME_VIEWS[props.isShelf ? FRAMES.shelf : FRAMES.run]
  return <FrameView {...props} />
}

const useStyles = themedStyles((colours) =>
  StyleSheet.create({
    headingRow: { justifyContent: 'center' },
    heading: {
      flexDirection: 'row',
      alignItems: 'center',
      alignSelf: 'flex-start',
      gap: TV_SIZES.space3,
      minHeight: TV_SIZES.controlLarge,
      paddingHorizontal: TV_SIZES.space3,
      // Out by its own padding and edge, so the title stands over the first poster's left side.
      marginLeft: -(TV_SIZES.space3 + TV_SIZES.tvFocusRing),
      borderRadius: TV_SIZES.radius,
      borderWidth: TV_SIZES.tvFocusRing,
      borderColor: 'transparent',
    },
    focused: { borderColor: colours.text, backgroundColor: colours.quiet },
    title: {
      color: colours.text,
      fontSize: TV_SIZES.textXl,
      lineHeight: TV_SIZES.textXl * LINE_RATIO,
    },
    seeAll: { color: colours.muted, fontSize: TV_SIZES.text, fontWeight: '600' },
    cards: { flexDirection: 'row', paddingVertical: GROWTH_ROOM },
    rowCards: { paddingVertical: TV_SIZES.space1 },
    // Out to the screen's edges past the list's gutters, which the row keeps inside itself.
    shelfSlot: { marginHorizontal: -TV_GUTTER },
    shelf: { paddingHorizontal: TV_GUTTER, paddingVertical: GROWTH_ROOM },
  }),
)
