import { STUDIOS_COPY, STEPS, type Step } from '@raven/core'
import { type ComponentRef, useEffect, useRef } from 'react'
import { Animated, FlatList, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { StudioHero, StudioWays } from '@/layouts/StudioHero.touch'
import { StudioLogo } from '@/layouts/StudioLogo'
import {
  type StudioCardsProps,
  StudioNotice,
  type StudioPartsScale,
  studioRowsFor,
} from '@/layouts/StudioParts'
import { TouchCard } from '@/layouts/TouchCard'
import { gridColumnsOf } from '@/layouts/gridRows'
import { BREAKPOINTS, SCREEN_CLASSES, type ScreenClass, isTabletClass } from '@/layouts/screenSizes'
import {
  type StudioKit,
  type StudioLayoutProps,
  type StudioRow,
  studioRowsOf,
} from '@/layouts/studioKit'
import { useScreenClass } from '@/layouts/useScreenClass'
import { useStudioGlide } from '@/layouts/useStudioGlide'
import { CARD_SHAPES } from '@/queries/cards'
import { CARD_FACES } from '@/queries/libraryGrid'
import type { StudioPane } from '@/queries/studioCards'
import { OPACITIES, SIZES } from '@/theme/appTheme'
import { studioGroundOf } from '@/theme/studioGround'
import { pictureStyles } from '@/theme/useTheme'

const GAP = SIZES.space3

// The narrowest a poster stands on each class of screen, so a phone holds three across.
const LEAST_POSTERS = {
  [SCREEN_CLASSES.phone]: 100,
  [SCREEN_CLASSES.tablet]: 150,
  [SCREEN_CLASSES.wide]: 168,
} as const satisfies Record<ScreenClass, number>

// A studio in the row of them at the foot of the page, as wide as the web's.
const STRIP_WIDTH = 120

const STRIP_LOGO = { width: 88, height: 32 } as const

// How many rows of the studios either side are drawn, enough to fill the screen as they are swiped into view.
const NEIGHBOUR_ROWS = 3

type PaneProps = Pick<StudioLayoutProps, 'play' | 'notice' | 'onOpen' | 'onChange'> & {
  studio: StudioPane
  // Whether it is the studio the page is on, not one waiting either side of it.
  isUp: boolean
  isScrollable: boolean
  onStep: (step: Step) => void
}

// The heading of a run of titles and what stands in for them, at a finger's size.
const PARTS = {
  heading: {
    title: SIZES.textLg,
    count: SIZES.textSm,
    gap: SIZES.space3,
    inset: 0,
    top: SIZES.space4,
    bottom: SIZES.space2,
  },
  notice: {
    words: SIZES.text,
    inset: SIZES.space3,
    above: SIZES.space3,
    markTop: SIZES.space5,
    markGap: SIZES.space3,
    markWidth: SIZES.space6,
  },
} as const satisfies StudioPartsScale

const CardsRow = ({ cards, width, onOpen }: StudioCardsProps) => {
  const styles = useStyles()
  return (
    <View style={styles.cards}>
      {cards.map((card) => (
        <TouchCard
          key={card.key}
          card={card}
          isOverPicture
          onPress={() => onOpen(card)}
          width={width}
        />
      ))}
    </View>
  )
}

const RowView = studioRowsFor({ scale: PARTS.heading, Cards: CardsRow })

type StripProps = Pick<StudioPane, 'strip'> & Pick<StudioLayoutProps, 'onChange'>

// Other studios to go straight to, by their logos, the open one marked, on as many lines as they need.
const Strip = ({ strip, onChange }: StripProps) => {
  const styles = useStyles()
  return (
    <View accessibilityLabel={STUDIOS_COPY.title} style={styles.strip}>
      {strip.map(({ studioKey, face, isOpen }) => (
        <Pressable
          key={studioKey}
          accessibilityLabel={face.name}
          accessibilityRole="button"
          accessibilityState={{ selected: isOpen }}
          onPress={() => onChange(studioKey)}
          style={({ pressed }) => [
            styles.stripStudio,
            isOpen && styles.stripOpen,
            pressed && styles.pressed,
          ]}
        >
          <StudioLogo box={STRIP_LOGO} studio={face} />
        </Pressable>
      ))}
    </View>
  )
}

/**
 * One studio's page, filling the window: its top, then its shows and its movies as posters, the
 * rows near the screen alone drawn, and on a tablet the row of other studios. One either side of
 * the studio shown is drawn too, a few rows of it and nothing said aloud, so it is there as a
 * finger swipes it into view.
 */
const Pane = ({
  studio,
  play,
  notice,
  isUp,
  isScrollable,
  onOpen,
  onChange,
  onStep,
}: PaneProps) => {
  const window = useWindowDimensions()
  const insets = useSafeAreaInsets()
  const screen = useScreenClass()
  const left = SIZES.space3 + insets.left
  const right = SIZES.space3 + insets.right
  const list = useRef<ComponentRef<typeof FlatList<StudioRow>>>(null)
  // A studio left behind goes back to its top, where it opens the next time.
  useEffect(() => {
    if (!isUp) list.current?.scrollToOffset({ offset: 0, animated: false })
  }, [isUp])
  // One chosen at the foot of the page takes this one's place, shown from its top.
  const jump: StudioLayoutProps['onChange'] = (studioKey) => {
    onChange(studioKey)
    list.current?.scrollToOffset({ offset: 0, animated: false })
  }
  const { columnsOf, widthOf } = gridColumnsOf({
    room: window.width - left - right,
    gap: GAP,
    leastOf: () => LEAST_POSTERS[screen],
  })
  const run = { shape: CARD_SHAPES.poster, faces: CARD_FACES.cards, isShelf: false }
  const rows = studioRowsOf({ shelves: studio.shelves, columns: columnsOf(run) })
  const width = widthOf(run)

  type RenderRowProps = { item: StudioRow }

  const renderRow = ({ item: row }: RenderRowProps) => (
    <View style={{ paddingLeft: left, paddingRight: right }}>
      <RowView onOpen={onOpen} row={row} width={width} />
    </View>
  )

  return (
    <View
      accessibilityElementsHidden={!isUp}
      importantForAccessibility={isUp ? 'auto' : 'no-hide-descendants'}
      style={[layer.pane, { backgroundColor: studioGroundOf(studio.face.tint) }]}
    >
      <FlatList
        ref={list}
        contentContainerStyle={{ paddingBottom: insets.bottom + SIZES.space5 }}
        data={isUp ? rows : rows.slice(0, NEIGHBOUR_ROWS)}
        initialNumToRender={NEIGHBOUR_ROWS}
        keyExtractor={(row) => row.key}
        ListFooterComponent={
          <>
            <StudioNotice notice={notice} scale={PARTS.notice} />
            {isTabletClass(screen) && studio.strip.length > 0 && (
              <View style={{ paddingLeft: left, paddingRight: right }}>
                <Strip onChange={jump} strip={studio.strip} />
              </View>
            )}
          </>
        }
        ListHeaderComponent={
          <StudioHero
            isWide={window.width >= BREAKPOINTS.tablet}
            onStep={onStep}
            play={play}
            studio={studio}
          />
        }
        renderItem={renderRow}
        scrollEnabled={isScrollable}
      />
    </View>
  )
}

/**
 * A studio's page under the thumb, the whole screen in the studio's own colour. Its logo is the
 * title and leads to the ones either side: a swipe carries the page with the finger and lets go
 * into the next, and the buttons glide there the same way. The studios either side stand ready,
 * so a step moves to what is already drawn.
 */
const StudioLayout = ({
  studio,
  neighbours,
  play,
  notice,
  onOpen,
  onChange,
  onAll,
  onClose,
}: StudioLayoutProps) => {
  const { width } = useWindowDimensions()
  const { place, isSwiping, offsetOf, glideTo, handlers } = useStudioGlide({
    studio,
    neighbours,
    onChange,
    width,
  })
  const panes = [
    { at: place + STEPS.previous, pane: neighbours?.previous ?? null, isUp: false },
    { at: place, pane: studio, isUp: true },
    { at: place + STEPS.next, pane: neighbours?.next ?? null, isUp: false },
  ]
  return (
    <View style={[layer.screen, { backgroundColor: studioGroundOf(studio.face.tint) }]}>
      <View style={layer.strip} {...handlers}>
        {panes.map(
          ({ at, pane, isUp }) =>
            pane !== null && (
              // Kept by its place, not its studio, so the pane stepped to stays as it is drawn.
              <Animated.View
                key={at}
                style={[layer.place, { width, transform: [{ translateX: offsetOf(at) }] }]}
              >
                <Pane
                  isScrollable={!isSwiping}
                  isUp={isUp}
                  notice={isUp ? notice : null}
                  onChange={onChange}
                  onOpen={onOpen}
                  onStep={glideTo}
                  play={play}
                  studio={pane}
                />
              </Animated.View>
            ),
        )}
      </View>
      <StudioWays isWide={width >= BREAKPOINTS.tablet} onAll={onAll} onClose={onClose} />
    </View>
  )
}

export const touchStudio: StudioKit = { StudioLayout }

const layer = StyleSheet.create({
  screen: { flex: 1, overflow: 'hidden' },
  strip: { flex: 1 },
  place: { position: 'absolute', top: 0, bottom: 0, left: 0 },
  pane: { flex: 1 },
})

const useStyles = pictureStyles((colours) =>
  StyleSheet.create({
    pressed: { opacity: OPACITIES.pressed },
    strip: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: SIZES.space1,
      paddingTop: SIZES.space4,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colours.line,
    },
    stripStudio: {
      width: STRIP_WIDTH,
      alignItems: 'center',
      paddingVertical: SIZES.space2,
      borderRadius: SIZES.radiusLg,
    },
    stripOpen: { backgroundColor: colours.raised },
    cards: { flexDirection: 'row', gap: GAP, paddingBottom: SIZES.space4 },
  }),
)
