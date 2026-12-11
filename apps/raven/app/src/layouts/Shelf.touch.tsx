import { useRouter } from 'expo-router'
import { Children, type ComponentType, type ReactNode, useState } from 'react'
import {
  FlatList,
  type LayoutChangeEvent,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native'

import { BingeCardView } from '@/layouts/BingeCard.touch'
import { Chip } from '@/layouts/Chip.touch'
import { BingeRowView } from '@/layouts/BingeRow.touch'
import { Text, TEXT_VARIANTS } from '@/layouts/Text'
import { CARD_SHAPES, type ShelfCard } from '@/queries/cards'
import { pictureHeightOf } from '@/layouts/Card'
import { TouchCard, touchCaptionHeightOf } from '@/layouts/TouchCard'
import { BREAKPOINTS } from '@/layouts/screenSizes'
import { LINE_RATIO } from '@/layouts/textHeights'
import {
  type BingeRowsProps,
  type BingeShelfProps,
  NOTHING_HERE,
  SEE_ALL,
  SHELF_STATES,
  type ShelfKit,
  type ShelfProps,
  type ShelfState,
  type ShelvesProps,
  bingeRowsOf,
  seeAllLabelOf,
  seeAllOf,
  shelfOrderToggleOf,
  shelfStateOf,
  type ShelfPageProps,
} from '@/layouts/shelfKit'
import { BINGE_COPY } from '@/queries/bingeCards'
import { SHELF_LAYOUTS, type ShelfLayout } from '@/queries/homeShelves'
import { wordsNotice } from '@/layouts/loadingKit'
import { TouchNotice, TouchShelfPage } from '@/layouts/TouchShelfPage'
import { SearchEveryLibrary } from '@/layouts/TouchSearchBar'
import { SCROLL_AXES, useScrollWindow } from '@/layouts/useScrollWindow'
import { searchHrefOf } from '@/routes'
import { OPACITIES, SIZES } from '@/theme/appTheme'
import { themedStyles } from '@/theme/useTheme'

// Card widths in points: about two and a half posters across a phone, more on a tablet.
const CARD_WIDTHS = {
  phone: { [CARD_SHAPES.poster]: 128, [CARD_SHAPES.wide]: 288, [CARD_SHAPES.square]: 128 },
  tablet: { [CARD_SHAPES.poster]: 168, [CARD_SHAPES.wide]: 400, [CARD_SHAPES.square]: 168 },
} as const

const useCardWidths = () => {
  const { width } = useWindowDimensions()
  return width >= BREAKPOINTS.tablet ? CARD_WIDTHS.tablet : CARD_WIDTHS.phone
}

// Whether the window is wide enough for two columns of wide cards, as on a tablet.
const useIsWide = (): boolean => useWindowDimensions().width >= BREAKPOINTS.tablet

// A grid's columns: two where there is room, one stacked column on a phone.
const columnsOf = (isWide: boolean): number => (isWide ? 2 : 1)

/**
 * The width a section has for its cards: the window's less the page's side margins until it
 * is laid out, then what it measures, which also takes the side insets held sideways out.
 */
const useMeasuredWidth = () => {
  const { width: windowWidth } = useWindowDimensions()
  const [measured, setMeasured] = useState<number | null>(null)
  const onLayout = (event: LayoutChangeEvent) => setMeasured(event.nativeEvent.layout.width)
  return { width: measured ?? windowWidth - SIZES.space3 * 2, onLayout }
}

type ColumnWidthOfProps = { width: number; columns: number }

const columnWidthOf = ({ width, columns }: ColumnWidthOfProps): number =>
  (width - SIZES.space3 * (columns - 1)) / columns

/**
 * A binge card's height for its width: taller than a resume card's 16:9 everywhere, so the
 * synopsis has room, and short and wide where one card spans a tablet.
 */
const BINGE_RATIOS = { full: 0.42, half: 0.7, stacked: 0.78 } as const

/**
 * Shelves drawn before any scroll, the shelves a scroll toward the end adds, and how many screens
 * below the view are drawn: a library's shelf reads its cards as it is drawn, so a shelf further
 * down asks the server nothing until the page comes within a screen of it.
 */
const SHELF_WINDOW = { first: 3, step: 2, ahead: 1 } as const

/**
 * Home's shelves under the header and the search field: Binge, the hero and Continue watching
 * first, then each library's shelf as the page scrolls near it.
 */
const Shelves = ({ title, notice, children }: ShelvesProps) => {
  const router = useRouter()
  const shelves = Children.toArray(children)
  const { count, ...scrollWindow } = useScrollWindow({
    ...SHELF_WINDOW,
    total: shelves.length,
    axis: SCROLL_AXES.vertical,
  })
  return (
    <TouchShelfPage
      isHome
      notice={notice === null ? null : wordsNotice(notice)}
      scrollWindow={scrollWindow}
      search={<SearchEveryLibrary onSearch={(query) => router.push(searchHrefOf(query))} />}
      title={title}
    >
      {shelves.slice(0, count)}
    </TouchShelfPage>
  )
}

type ShelfHeadingProps = { title: string; children?: ReactNode }

// A shelf's title as its heading, and whatever stands beside it on its row.
const ShelfHeading = ({ title, children }: ShelfHeadingProps) => {
  const styles = useStyles()
  return (
    <View style={styles.titleRow}>
      <Text
        variant={TEXT_VARIANTS.display}
        accessibilityRole="header"
        numberOfLines={1}
        style={styles.shelfTitle}
      >
        {title}
      </Text>
      {children}
    </View>
  )
}

type ShelfTitleProps = Pick<
  ShelfProps,
  'shelf' | 'onOpenLibrary' | 'onOpenContinue' | 'onTurnOrder'
>

/**
 * A shelf's title, and beside a library's its order toggle and the way into the library, as
 * the web's shelf heading links to it; beside Continue watching, the way to every video in
 * progress once it holds more than Home shows.
 */
const ShelfTitle = ({ shelf, onOpenLibrary, onOpenContinue, onTurnOrder }: ShelfTitleProps) => {
  const seeAll = seeAllOf({ shelf, onOpenLibrary, onOpenContinue })
  const toggle = shelfOrderToggleOf({ shelf, onTurnOrder })
  const styles = useStyles()
  return (
    <ShelfHeading title={shelf.title}>
      {toggle !== null && (
        <Chip icon={toggle.icon} label={toggle.label} onPress={toggle.onTurn} text={toggle.text} />
      )}
      {seeAll !== null && (
        <Pressable
          accessibilityLabel={seeAllLabelOf(shelf.title)}
          accessibilityRole="link"
          hitSlop={SIZES.space2}
          onPress={seeAll}
          style={({ pressed }) => pressed && styles.pressed}
        >
          <Text style={styles.seeAll}>{SEE_ALL}</Text>
        </Pressable>
      )}
    </ShelfHeading>
  )
}

// A shelf with no cards: its line in place of the row.
const EmptyRow = () => <TouchNotice>{NOTHING_HERE}</TouchNotice>

type CardsRowProps = ShelfProps

/**
 * How many cards a row draws at first and adds at a time, more than a tablet's width holds, and
 * how many widths of it stay drawn around the view: a card off to the side is not drawn, so its
 * picture is not fetched until the row scrolls near it.
 */
const ROW_WINDOW = { first: 8, batch: 6, widths: 3 } as const

type RenderCardProps = { item: ShelfCard }

// A shelf's row, which scrolls sideways and comes to rest on a card's edge.
const CardsRow = ({ shelf, onOpen }: CardsRowProps) => {
  const widths = useCardWidths()
  const styles = useStyles()
  const snaps = shelf.cards.reduce<number[]>(
    (offsets, card) => offsets.concat((offsets.at(-1) ?? 0) + widths[card.shape] + SIZES.space3),
    [0],
  )
  const renderCard = ({ item: card }: RenderCardProps) => (
    <TouchCard card={card} onPress={() => onOpen(card)} width={widths[card.shape]} />
  )
  return (
    <FlatList
      contentContainerStyle={styles.row}
      data={shelf.cards}
      decelerationRate="fast"
      getItemLayout={(_cards, index) => ({
        index,
        length: (snaps[index + 1] ?? 0) - (snaps[index] ?? 0),
        offset: SIZES.space3 + (snaps[index] ?? 0),
      })}
      horizontal
      initialNumToRender={ROW_WINDOW.first}
      keyExtractor={(card) => card.key}
      /**
       * Under a search box the keyboard may be up: a card's first tap opens it, not only
       * puts the keyboard away.
       */
      keyboardShouldPersistTaps="handled"
      maxToRenderPerBatch={ROW_WINDOW.batch}
      renderItem={renderCard}
      showsHorizontalScrollIndicator={false}
      snapToOffsets={snaps}
      windowSize={ROW_WINDOW.widths}
    />
  )
}

/**
 * A library's row while its cards are read: an empty band as tall as the row of cards it waits
 * for, so the shelves below stay where they will be.
 */
const WaitingRow = ({ shelf }: CardsRowProps) => {
  const widths = useCardWidths()
  const { fontScale } = useWindowDimensions()
  const shape = shelf.waitingFor
  // The cards' picture and caption, and the room the row keeps under them.
  const height =
    shape === null
      ? 0
      : pictureHeightOf({ shape, width: widths[shape] }) +
        touchCaptionHeightOf(fontScale) +
        SIZES.space2
  return <View style={{ height }} />
}

/**
 * Wide cards in a grid that does not scroll: two columns on a tablet, one stacked column on a
 * phone, each card as wide as its column.
 */
const CardsGrid = ({ shelf, onOpen }: CardsRowProps) => {
  const styles = useStyles()
  const { width, onLayout } = useMeasuredWidth()
  const columnWidth = columnWidthOf({ width, columns: columnsOf(useIsWide()) })
  return (
    <View onLayout={onLayout} style={styles.grid}>
      {width > 0 &&
        shelf.cards.map((card) => (
          <TouchCard key={card.key} card={card} onPress={() => onOpen(card)} width={columnWidth} />
        ))}
    </View>
  )
}

const SHELF_FILLS = {
  [SHELF_LAYOUTS.row]: CardsRow,
  [SHELF_LAYOUTS.grid]: CardsGrid,
} as const satisfies Record<ShelfLayout, ComponentType<ShelfProps>>

const FilledShelf = (props: ShelfProps) => {
  const Fill = SHELF_FILLS[props.shelf.layout]
  return <Fill {...props} />
}

const SHELF_ROWS = {
  [SHELF_STATES.waiting]: WaitingRow,
  [SHELF_STATES.empty]: EmptyRow,
  [SHELF_STATES.filled]: FilledShelf,
} as const satisfies Record<ShelfState, ComponentType<ShelfProps>>

/**
 * A shelf under the thumb: its title, then a row that scrolls sideways and comes to rest on a
 * card's edge, each card as wide as its own shape asks, or Continue watching's grid.
 */
const Shelf = (props: ShelfProps) => {
  const styles = useStyles()
  const Row = SHELF_ROWS[shelfStateOf(props.shelf)]
  return (
    <View style={styles.shelf}>
      <ShelfTitle
        onOpenContinue={props.onOpenContinue}
        onOpenLibrary={props.onOpenLibrary}
        onTurnOrder={props.onTurnOrder}
        shelf={props.shelf}
      />
      <Row {...props} />
    </View>
  )
}

/**
 * The shows the viewer binges, first on Home: on a tablet the first across the whole width and
 * the rest side by side under it, as the web's; on a phone stacked, each larger than a resume
 * card. Nothing is drawn while there are none.
 */
const BingeShelf = ({ cards, onOpen }: BingeShelfProps) => {
  const styles = useStyles()
  const isWide = useIsWide()
  const { width, onLayout } = useMeasuredWidth()
  const rows = isWide ? bingeRowsOf(cards) : cards.map((card) => [card])
  return (
    cards.length > 0 && (
      <View style={styles.shelf}>
        <ShelfHeading title={BINGE_COPY.title} />
        <View onLayout={onLayout} style={styles.grid}>
          {width > 0 &&
            rows.flatMap((row) => {
              const cardWidth = columnWidthOf({ width, columns: row.length })
              const ratio = bingeRatioOf({ isWide, columns: row.length })
              return row.map((card) => (
                <BingeCardView
                  key={card.key}
                  card={card}
                  height={cardWidth * ratio}
                  onOpen={onOpen}
                  width={cardWidth}
                />
              ))
            })}
        </View>
      </View>
    )
  )
}

type BingeRatioOfProps = { isWide: boolean; columns: number }

const bingeRatioOf = ({ isWide, columns }: BingeRatioOfProps): number => {
  if (!isWide) return BINGE_RATIOS.stacked
  return columns === 1 ? BINGE_RATIOS.full : BINGE_RATIOS.half
}

// A page of shelves under the thumb, as the search page is laid out, with no search box.
const ShelfPage = ({ title, onBack, note, children }: ShelfPageProps) => {
  const styles = useStyles()
  return (
    <TouchShelfPage notice={null} onBack={onBack} search={null} title={title}>
      {note !== null && (
        <Text variant={TEXT_VARIANTS.display} style={styles.note}>
          {note}
        </Text>
      )}
      {children}
    </TouchShelfPage>
  )
}

// The Binge page's list under the thumb: a row a show, stacked down the page.
const BingeRows = ({ cards, onOpen, heading }: BingeRowsProps) => {
  const styles = useStyles()
  return (
    cards.length > 0 && (
      <View style={styles.shelf}>
        <ShelfHeading title={heading} />
        <View accessibilityRole="list" style={styles.rows}>
          {cards.map((card) => (
            <BingeRowView key={card.key} card={card} onOpen={onOpen} />
          ))}
        </View>
      </View>
    )
  )
}

// Home on a phone or tablet: Binge, then the shelves stacked down the page, each scrolled sideways.
export const touchShelf: ShelfKit = { Shelves, Shelf, BingeShelf, BingeRows, ShelfPage }

const useStyles = themedStyles((colours) =>
  StyleSheet.create({
    note: {
      color: colours.text,
      fontSize: SIZES.textLg,
      lineHeight: SIZES.textLg * LINE_RATIO,
      paddingHorizontal: SIZES.space3,
    },
    shelf: { gap: SIZES.space2 },
    rows: { gap: SIZES.space3, paddingHorizontal: SIZES.space3 },
    titleRow: {
      flexDirection: 'row',
      alignItems: 'baseline',
      justifyContent: 'space-between',
      gap: SIZES.space2,
      paddingHorizontal: SIZES.space3,
    },
    shelfTitle: {
      flex: 1,
      flexShrink: 1,
      color: colours.text,
      fontSize: SIZES.textLg,
      fontWeight: 'bold',
    },
    seeAll: { color: colours.muted, fontSize: SIZES.textSm, fontWeight: '600' },
    pressed: { opacity: OPACITIES.pressed },
    // The bottom room keeps a resume card's shadow from being cut off by the row.
    row: { gap: SIZES.space3, paddingHorizontal: SIZES.space3, paddingBottom: SIZES.space2 },
    grid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: SIZES.space3,
      marginHorizontal: SIZES.space3,
      paddingBottom: SIZES.space2,
    },
  }),
)
