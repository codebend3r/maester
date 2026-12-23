import { type ComponentRef, type ComponentType, useRef } from 'react'
import {
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native'

import { FocusBand } from '@/layouts/FocusBand'
import { FocusCard } from '@/layouts/FocusCard'
import { type PlateView, StudioHero } from '@/layouts/StudioHero.focus'
import { StudioLogo } from '@/layouts/StudioLogo'
import {
  type StudioCardsProps,
  StudioNotice,
  type StudioPartsScale,
  studioRowsFor,
} from '@/layouts/StudioParts'
import { useOpeningFocus, useScreenFocusScope } from '@/layouts/focus'
import {
  type StudioKit,
  type StudioLayoutProps,
  type StudioRow,
  studioRowsOf,
} from '@/layouts/studioKit'
import { requestTVFocus } from '@/layouts/tvFocus'
import type { StudioPane, StudioStripFace } from '@/queries/studioCards'
import { studioGroundOf } from '@/theme/studioGround'
import { TV_GUTTER, TV_SIZES, tvSize } from '@/theme/tvSizes'
import { pictureStyles } from '@/theme/useTheme'

// A studio in the row at the foot of the page.
const STRIP_LOGO = { width: tvSize(140), height: tvSize(42) } as const

const COLUMNS = 8

const GAP = TV_SIZES.space4

// Rows drawn at once: a screen's worth, with one more coming into view.
const ROWS_AT_ONCE = 3

// Screens of rows kept drawn: the one in view and one above and below it.
const PAGE_WINDOW = 3

// The heading of a run of titles and what stands in for them, at a TV's size.
const PARTS = {
  heading: {
    title: TV_SIZES.textXl,
    count: TV_SIZES.text,
    gap: TV_SIZES.space4,
    inset: TV_GUTTER,
    top: TV_SIZES.space4,
    bottom: 0,
  },
  notice: {
    words: TV_SIZES.textLg,
    inset: TV_GUTTER,
    above: 0,
    markTop: TV_SIZES.space6,
    markGap: TV_SIZES.space3,
    markWidth: TV_SIZES.space8,
  },
} as const satisfies StudioPartsScale

const FullRow = ({ cards, width, onOpen }: StudioCardsProps) => {
  const styles = useStyles()
  return (
    <View style={styles.cards}>
      {cards.map((card) => (
        <FocusCard
          key={card.key}
          card={card}
          isOverPicture
          isPreferred={false}
          onPress={() => onOpen(card)}
          width={width}
        />
      ))}
    </View>
  )
}

// A row that stops short of the far edge: a band as wide as the screen, so Down from anything to its right still lands on it.
const ShortRow = (props: StudioCardsProps) => (
  <FocusBand>
    <FullRow {...props} />
  </FocusBand>
)

const LINES = { full: 'full', short: 'short' } as const

const LINE_VIEWS = {
  [LINES.full]: FullRow,
  [LINES.short]: ShortRow,
} as const satisfies Record<(typeof LINES)[keyof typeof LINES], ComponentType<StudioCardsProps>>

const CardsRow = (props: StudioCardsProps) => {
  const Line = LINE_VIEWS[props.cards.length < COLUMNS ? LINES.short : LINES.full]
  return <Line {...props} />
}

const RowView = studioRowsFor({ scale: PARTS.heading, Cards: CardsRow })

type StripStudioProps = { studio: StudioStripFace; onPress: () => void }

// A studio in the row at the foot of the page, ringed while the remote is on it, the open one on glass.
const StripStudio = ({ studio: { face, isOpen }, onPress }: StripStudioProps) => {
  const styles = useStyles()
  const { settle } = useOpeningFocus()
  return (
    <Pressable
      accessibilityLabel={face.name}
      accessibilityRole="button"
      accessibilityState={{ selected: isOpen }}
      onFocus={settle}
      onPress={onPress}
      style={({ focused }) => [
        styles.stripStudio,
        isOpen && styles.stripOpen,
        focused && styles.focused,
      ]}
    >
      <StudioLogo box={STRIP_LOGO} studio={face} />
    </Pressable>
  )
}

type StripProps = Pick<StudioPane, 'strip'> & Pick<StudioLayoutProps, 'onChange'>

// Other studios to go straight to, by their logos: one row the remote moves along, last on the page.
const Strip = ({ strip, onChange }: StripProps) => {
  const styles = useStyles()
  return (
    <FocusBand>
      <ScrollView
        contentContainerStyle={styles.strip}
        horizontal
        showsHorizontalScrollIndicator={false}
      >
        {strip.map((studio) => (
          <StripStudio
            key={studio.studioKey}
            onPress={() => onChange(studio.studioKey)}
            studio={studio}
          />
        ))}
      </ScrollView>
    </FocusBand>
  )
}

/**
 * A studio's page on a TV, the whole screen in the studio's own colour: the remote opens on Play
 * something, the studios either side are to its right, and its shows and movies are rows of
 * posters below, the ones near the screen alone drawn, over a row of other studios. Another
 * studio takes this one's place, so Menu or Back leaves in one press.
 */
const StudioLayout = ({
  studio,
  play,
  notice,
  onOpen,
  onChange,
  onAll,
  onClose,
}: StudioLayoutProps) => {
  const window = useWindowDimensions()
  // The page's hold on its screen's focus; each part above reads the opening focus itself.
  useScreenFocusScope()
  const list = useRef<ComponentRef<typeof FlatList<StudioRow>>>(null)
  const main = useRef<PlateView>(null)
  // Chosen at the foot of the page, a studio is shown from its top, with the remote on its Play something again.
  const jump: StudioLayoutProps['onChange'] = (studioKey) => {
    onChange(studioKey)
    list.current?.scrollToOffset({ offset: 0, animated: false })
    requestTVFocus(main.current)
  }
  const width = (window.width - 2 * TV_GUTTER - (COLUMNS - 1) * GAP) / COLUMNS

  type RenderRowProps = { item: StudioRow }

  const renderRow = ({ item: row }: RenderRowProps) => (
    <RowView onOpen={onOpen} row={row} width={width} />
  )

  return (
    <View style={[layer.screen, { backgroundColor: studioGroundOf(studio.face.tint) }]}>
      {/* The fork wraps the list in a guide that takes no style, so `flex` never reaches it: the list is given the screen's height. */}
      <FlatList
        ref={list}
        contentContainerStyle={layer.content}
        data={studioRowsOf({ shelves: studio.shelves, columns: COLUMNS })}
        initialNumToRender={ROWS_AT_ONCE}
        keyExtractor={(row) => row.key}
        ListFooterComponent={
          <>
            <StudioNotice notice={notice} scale={PARTS.notice} />
            {studio.strip.length > 0 && <Strip onChange={jump} strip={studio.strip} />}
          </>
        }
        ListHeaderComponent={
          <StudioHero
            main={main}
            onAll={onAll}
            onChange={onChange}
            onClose={onClose}
            play={play}
            studio={studio}
          />
        }
        // Android would detach what is off the screen, and Down then scrolls to the row of studios without landing on it.
        removeClippedSubviews={false}
        renderItem={renderRow}
        style={{ height: window.height }}
        windowSize={PAGE_WINDOW}
      />
    </View>
  )
}

export const focusStudio: StudioKit = { StudioLayout }

const layer = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingBottom: TV_SIZES.space6 },
})

const useStyles = pictureStyles((colours) =>
  StyleSheet.create({
    focused: { borderColor: colours.text },
    strip: {
      gap: TV_SIZES.space2,
      paddingHorizontal: TV_GUTTER,
      paddingVertical: TV_SIZES.space4,
    },
    stripOpen: { backgroundColor: colours.raised },
    stripStudio: {
      padding: TV_SIZES.space3,
      borderRadius: TV_SIZES.radiusLg,
      borderWidth: TV_SIZES.tvFocusRing,
      borderColor: 'transparent',
    },
    cards: {
      flexDirection: 'row',
      gap: GAP,
      paddingHorizontal: TV_GUTTER,
      paddingVertical: TV_SIZES.space3,
    },
  }),
)
