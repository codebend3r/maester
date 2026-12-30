import { isSameDrawing } from '@/layouts/sameDrawing'
import { useRoute } from 'expo-router'
import {
  Children,
  type ComponentRef,
  type ComponentType,
  memo,
  useEffect,
  useLayoutEffect,
  useRef,
  type ReactNode,
} from 'react'
import {
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native'

import { Text, TEXT_VARIANTS } from '@/layouts/Text'
import type { ShelfCard } from '@/queries/cards'
import type { ShelfView } from '@/queries/homeShelves'

import { FocusBand } from '@/layouts/FocusBand'
import { columnWidthOf, useMeasuredWidth } from '@/layouts/gridScaffold'
import { focusCaptionHeightOf, focusCardWidthOf, FocusCard } from '@/layouts/FocusCard'
import { pictureHeightOf } from '@/layouts/Card'
import { useOpeningFocus, useScreenFocusScope } from '@/layouts/focus'
import {
  type BingeRowsProps,
  type BingeShelfProps,
  NOTHING_HERE,
  SHELF_STATES,
  type ShelfKit,
  type ShelfProps,
  type ShelfState,
  type ShelvesProps,
  seeAllLabelOf,
  seeAllOf,
  seeAllWordsOf,
  shelfOrderToggleOf,
  shelfStateOf,
  type ShelfPageProps,
} from '@/layouts/shelfKit'
import { BingePanels } from '@/layouts/BingePanel.focus'
import { BingeRowFocus } from '@/layouts/BingeRow.focus'
import { SHELF_LAYOUTS, type ShelfLayout } from '@/queries/homeShelves'
import { HomePlate } from '@/layouts/HomePlate.focus'
import { PlateButton } from '@/layouts/tvControls'
import { scrollTargetOf } from '@/layouts/shelfScroll'
import { ShelfSlot } from '@/layouts/ShelfSlot'
import { SCROLL_AXES, useScrollWindow } from '@/layouts/useScrollWindow'
import { SideMenu, useSideMenuRoom } from '@/layouts/SideMenu.focus'
import { StreamingPlate } from '@/layouts/StreamingPill.focus'
import { reopenScreen, restoreIn, restoringCardOf, useScreenFocus } from '@/stores/screenFocus'
import {
  HOME_BANDS,
  forgetShelfView,
  onShelfRaised,
  shelfBandOf,
  shelfViewOf,
  viewShelves,
} from '@/stores/shelfBands'
import { useReduceMotion } from '@/stores/reduceMotion'
import { TV_DESIGN_WIDTH } from '@raven/native/headless'
import { TV_GUTTER, TV_SIZES, tvSize } from '@/theme/tvSizes'
import { themedStyles } from '@/theme/useTheme'

// Shelves drawn before any scroll, and the shelves a scroll toward the end adds.
const SHELF_WINDOW = { first: 3, step: 2 } as const

// Cards drawn in a row before any scroll, and the cards a scroll toward its end adds.
const CARD_WINDOW = { first: 8, step: 4 } as const

// How far down the page the streaming pill stands.
const PILL_TOP = tvSize(40)

// The room a shelf brought into view keeps from the view's edge: the shelves' own gap.
const SHELF_MARGIN = TV_SIZES.space4

/**
 * Brings the shelf of the card taking the focus back into view as Home returns, before the card
 * asks: on tvOS the focus engine refuses a view the shelves clip, and gives the remote to the
 * screen's top left control (the side menu's Search) instead. A Continue watching row added
 * above while Home was covered can push the card the screen was opened from below the view,
 * so the shelves scroll as the engine would have for a card in view, as little as it takes. A
 * layout effect, so it runs before the card's own effect asks in the same commit. Each shelf
 * says where it stands through `useShelfBand`, and the view's height and offset go to the same
 * store, where each shelf also reads whether it is near enough to the view to draw (`ShelfSlot`).
 */
const useReturningShelf = () => {
  const screen = useRoute().key
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null)
  const restore = useScreenFocus((state) => restoreIn({ state, screen }))
  useEffect(() => () => forgetShelfView({ screen }), [screen])
  // The system scrolls only as far as the control it focuses; the hero asks to stand whole.
  useEffect(
    () =>
      onShelfRaised({
        screen,
        onRaised: ({ top }) =>
          scroller.current?.scrollTo({ y: top, animated: !useReduceMotion.getState().isReduced }),
      }),
    [screen],
  )
  useLayoutEffect(() => {
    const shelf = restoringCardOf(restore)?.shelf ?? null
    if (shelf === null) return
    const band = shelfBandOf({ screen, shelf })
    if (band === null) return
    const target = scrollTargetOf({ band, ...shelfViewOf({ screen }), margin: SHELF_MARGIN })
    if (target === null) return
    scroller.current?.scrollTo({ y: target, animated: false })
    viewShelves({ screen, view: { offset: target } })
  }, [restore, screen])
  return {
    scroller,
    onLayout: ({ nativeEvent }: LayoutChangeEvent) =>
      viewShelves({ screen, view: { viewport: nativeEvent.layout.height } }),
    onScroll: ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) =>
      viewShelves({ screen, view: { offset: nativeEvent.contentOffset.y } }),
  }
}

/**
 * Home's shelves under its title, with the side menu beside them. Home draws them only once the
 * shelves are read, so the menu never stands alone as all tvOS has to give the opening focus to,
 * which belongs to the first card. Anything here taking the focus spends the opening focus, so a
 * shelf drawn later never pulls the focus back.
 */
const Shelves = ({
  title,
  notice,
  isFullBleed = false,
  isBingeFirst = false,
  onSearch,
  onSettings,
  libraries,
  onOpenPinned,
  children,
}: ShelvesProps) => {
  // Home's hold on its screen's focus; the menu's rows and the shelves' cards spend the opening focus themselves.
  useScreenFocusScope()
  const screen = useRoute().key
  const shelves = Children.toArray(children)
  const shelfWindow = useScrollWindow({
    ...SHELF_WINDOW,
    total: shelves.length,
    axis: SCROLL_AXES.vertical,
  })
  const { scroller, onLayout: measureShelves, onScroll: scrollShelves } = useReturningShelf()
  const styles = useStyles()
  const menuRoom = useSideMenuRoom()
  // A notice stands over the shelves, so the page keeps its title row above it.
  const isBleeding = isFullBleed && notice === null
  /**
   * The streaming pill lies over the page's top, clear of what the remote stops on: the title,
   * or the hero, whose buttons are at its foot. Binge's panels reach the top themselves, and Up
   * from one finds nothing inside its own edges, so over them the pill has a row of its own.
   */
  const isPillOver = !(isBleeding && isBingeFirst)
  // Up from the first shelf lands on the pill, and the page stands at its top while it does.
  const pill = {
    onFocused: () =>
      scroller.current?.scrollTo({ y: 0, animated: !useReduceMotion.getState().isReduced }),
    onGone: () => reopenScreen({ screen }),
  }
  return (
    <View style={[styles.screen, { paddingLeft: menuRoom }]}>
      <SideMenu
        libraries={libraries}
        onOpenPinned={onOpenPinned}
        onSearch={onSearch}
        onSettings={onSettings}
      />
      <ScrollView
        ref={scroller}
        accessibilityLabel={isBleeding ? title : undefined}
        contentContainerStyle={[styles.shelves, isBleeding && styles.bleeding]}
        onContentSizeChange={shelfWindow.onContentSizeChange}
        onLayout={(event) => {
          shelfWindow.onLayout(event)
          measureShelves(event)
        }}
        onScroll={(event) => {
          shelfWindow.onScroll(event)
          scrollShelves(event)
        }}
        scrollEventThrottle={100}
        style={styles.ground}
      >
        {!isPillOver && <StreamingPlate {...pill} row={styles.pillRow} />}
        {!isBleeding && (
          <View style={styles.pageRow}>
            <Text
              variant={TEXT_VARIANTS.display}
              accessibilityRole="header"
              style={styles.pageTitle}
            >
              {title}
            </Text>
          </View>
        )}
        {notice !== null && <Text style={styles.notice}>{notice}</Text>}
        {shelves.slice(0, shelfWindow.count)}
        {/* Last, so it is drawn over what it lies on. */}
        {isPillOver && (
          <StreamingPlate {...pill} isOverPicture={isBleeding} row={styles.pillOver} />
        )}
      </ScrollView>
    </View>
  )
}

type ShelfHeadingProps = { title: string; children?: ReactNode }

// A shelf's title as its heading, and whatever stands beside it on its row.
const ShelfHeading = ({ title, children }: ShelfHeadingProps) => {
  const styles = useStyles()
  return (
    <View style={styles.titleRow}>
      <Text variant={TEXT_VARIANTS.display} accessibilityRole="header" style={styles.shelfTitle}>
        {title}
      </Text>
      {children}
    </View>
  )
}

type ShelfTitleProps = Pick<
  ShelfProps,
  'shelf' | 'onOpen' | 'onOpenLibrary' | 'onOpenContinue' | 'onTurnOrder'
>

/**
 * A shelf's title, and after a library's its order toggle and the way into the library, which
 * the remote reaches above the row, as the web's shelf heading links to it; after Continue
 * watching, the way to every video in progress once it holds more than Home shows.
 */
const ShelfTitle = ({
  shelf,
  onOpen,
  onOpenLibrary,
  onOpenContinue,
  onTurnOrder,
}: ShelfTitleProps) => {
  const seeAll = seeAllOf({ shelf, onOpen, onOpenLibrary, onOpenContinue })
  const toggle = shelfOrderToggleOf({ shelf, onTurnOrder })
  const { settle } = useOpeningFocus()
  const styles = useStyles()
  return (
    <ShelfHeading title={shelf.title}>
      {toggle !== null && (
        <PlateButton
          icon={toggle.icon}
          label={toggle.label}
          onFocused={settle}
          onPress={toggle.onTurn}
          text={toggle.text}
        />
      )}
      {seeAll !== null && (
        <Pressable
          accessibilityLabel={seeAllLabelOf(shelf)}
          accessibilityRole="link"
          onFocus={settle}
          onPress={seeAll}
          style={({ focused }) => [styles.seeAll, focused && styles.focusedLink]}
        >
          {({ focused }) => (
            <Text style={[styles.seeAllLabel, focused === true && styles.focusedLabel]}>
              {seeAllWordsOf(shelf)}
            </Text>
          )}
        </Pressable>
      )}
    </ShelfHeading>
  )
}

type PlaceOfProps = { shelf: ShelfView; card: ShelfCard }

// Where a card sits on its screen: one title can sit on two shelves, as Continue watching's do.
const placeOf = ({ shelf, card }: PlaceOfProps): string => `${shelf.key}/${card.key}`

// A shelf with no cards: its line in place of the row.
const EmptyRow = () => {
  const styles = useStyles()
  return <Text style={styles.notice}>{NOTHING_HERE}</Text>
}

type CardsRowProps = ShelfProps

// A shelf's row of cards, a band the remote comes into on a card.
const CardsRow = ({ shelf, onOpen, isFirst = false }: CardsRowProps) => {
  const { isOpening } = useOpeningFocus()
  const cardWindow = useScrollWindow({
    ...CARD_WINDOW,
    total: shelf.cards.length,
    axis: SCROLL_AXES.horizontal,
  })
  const styles = useStyles()
  return (
    <FocusBand>
      <ScrollView
        contentContainerStyle={styles.row}
        horizontal
        onContentSizeChange={cardWindow.onContentSizeChange}
        onLayout={cardWindow.onLayout}
        onScroll={cardWindow.onScroll}
        scrollEventThrottle={100}
        showsHorizontalScrollIndicator={false}
      >
        {shelf.cards.slice(0, cardWindow.count).map((card, index) => (
          <FocusCard
            key={card.key}
            card={card}
            isPreferred={isOpening && isFirst && index === 0}
            onPress={() => onOpen(card)}
            place={placeOf({ shelf, card })}
            shelf={shelf.key}
            width={focusCardWidthOf(card.shape)}
          />
        ))}
      </ScrollView>
    </FocusBand>
  )
}

/**
 * A library's row while its cards are read: an empty band as tall as the row of cards it waits
 * for, so the shelves below stay where they will be and the window of shelves grows only as far
 * as the screen reaches.
 */
const WaitingRow = ({ shelf }: CardsRowProps) => {
  const { fontScale } = useWindowDimensions()
  const shape = shelf.waitingFor
  // The cards' picture and caption, and the room the row keeps above and below them.
  const height =
    shape === null
      ? 0
      : pictureHeightOf({ shape, width: focusCardWidthOf(shape) }) +
        focusCaptionHeightOf(fontScale) +
        TV_SIZES.space4 * 2
  return <View style={{ height }} />
}

// The columns of Continue watching's grid on a TV: three rows of two.
const GRID_COLUMNS = 2

/**
 * The height over the width of Continue watching's tiles on a TV: they stand at
 * about the web's, whose fixed 12.5rem height over half a laptop's page comes to near 3:1, so
 * its three rows fit the screen.
 */
const TILE_RATIO = 1 / 3

// The width a section has for its cards: the window's less the side menu and the gutters until it is laid out.
const useSectionWidth = () => {
  const menuRoom = useSideMenuRoom()
  return useMeasuredWidth({ fallback: tvSize(TV_DESIGN_WIDTH) - menuRoom - TV_GUTTER * 2 })
}

type ColumnWidthProps = { width: number; columns: number }

// A column's width, rounded down as tvOS lays it out.
const columnWidth = ({ width, columns }: ColumnWidthProps): number =>
  columnWidthOf({ width, columns, gap: TV_SIZES.space5, shouldRound: true })

/**
 * Continue watching's wide cards in two columns that do not scroll sideways, one band the
 * remote comes into on its first card and moves through by where the cards sit.
 */
const CardsGrid = ({ shelf, onOpen, isFirst = false }: CardsRowProps) => {
  const { isOpening } = useOpeningFocus()
  const { width, onLayout } = useSectionWidth()
  const styles = useStyles()
  const cardWidth = columnWidth({ width, columns: GRID_COLUMNS })
  return (
    <FocusBand>
      <View onLayout={onLayout} style={styles.grid}>
        {width > 0 &&
          shelf.cards.map((card, index) => (
            <FocusCard
              key={card.key}
              card={card}
              isPreferred={isOpening && isFirst && index === 0}
              onPress={() => onOpen(card)}
              place={placeOf({ shelf, card })}
              shelf={shelf.key}
              ratio={TILE_RATIO}
              width={cardWidth}
            />
          ))}
      </View>
    </FocusBand>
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
 * A shelf the remote moves along: its title, then one row, scrolled as focus moves. The row is a
 * band the width of the screen, so the remote coming down or up into it from anywhere lands on
 * a card: the first, or the one it last left there.
 */
const ShelfBody = (props: ShelfProps) => {
  const styles = useStyles()
  const Row = SHELF_ROWS[shelfStateOf(props.shelf)]
  return (
    <ShelfSlot shelf={props.shelf.key}>
      {/*
       * The key names the shelf to the e2e flows: the side menu also has a row named Continue
       * watching, and the remote on a card below can scroll the title off the screen, so the
       * whole shelf carries it.
       */}
      <View style={styles.shelf} testID={props.shelf.key}>
        <ShelfTitle
          onOpen={props.onOpen}
          onOpenContinue={props.onOpenContinue}
          onOpenLibrary={props.onOpenLibrary}
          onTurnOrder={props.onTurnOrder}
          shelf={props.shelf}
        />
        <Row {...props} />
      </View>
    </ShelfSlot>
  )
}

const Shelf = memo(ShelfBody, isSameDrawing<ShelfProps>)

/**
 * The shows the viewer binges, first on Home and with no heading of their own: panels that fill
 * the page from the side menu to the screen's edge (`BingePanels`). One band the remote comes
 * into on the first panel; nothing is drawn while there are none.
 */
const BingeShelfBody = ({ cards, onOpen, isFirst = false }: BingeShelfProps) => {
  const { isOpening } = useOpeningFocus()
  const menuRoom = useSideMenuRoom()
  const { width, onLayout } = useMeasuredWidth({ fallback: tvSize(TV_DESIGN_WIDTH) - menuRoom })
  return (
    cards.length > 0 && (
      <ShelfSlot shelf={HOME_BANDS.binge}>
        <FocusBand>
          <View onLayout={onLayout}>
            {width > 0 && (
              <BingePanels
                cards={cards}
                isPreferred={isOpening && isFirst}
                onOpen={onOpen}
                width={width}
              />
            )}
          </View>
        </FocusBand>
      </ShelfSlot>
    )
  )
}

const BingeShelf = memo(BingeShelfBody, isSameDrawing<BingeShelfProps>)

/**
 * A page of shelves on a TV other than Home: the Home plate and the page's name at the top,
 * the shelves below as rows the remote moves along, and a word in Young Serif where there are
 * none. It holds the screen's focus scope, so the first shelf can take the opening focus.
 */
const ShelfPage = ({ title, note, children }: ShelfPageProps) => {
  useScreenFocusScope()
  const styles = useStyles()
  return (
    <ScrollView contentContainerStyle={styles.pageOfShelves} style={styles.ground}>
      <View style={styles.pageHeader}>
        <HomePlate />
        <Text variant={TEXT_VARIANTS.display} accessibilityRole="header" style={styles.pageTitle}>
          {title}
        </Text>
        {note !== null && (
          <Text variant={TEXT_VARIANTS.display} style={styles.pageNote}>
            {note}
          </Text>
        )}
      </View>
      {children}
    </ScrollView>
  )
}

/**
 * The Binge page's list on a TV: a row a show down the screen, one band the remote comes into
 * on the first row.
 */
const BingeRows = ({ cards, onOpen, isFirst, heading, band }: BingeRowsProps) => {
  const { isOpening } = useOpeningFocus()
  const styles = useStyles()
  return (
    cards.length > 0 && (
      <ShelfSlot shelf={band}>
        <ShelfHeading title={heading} />
        <FocusBand>
          <View style={styles.bingeRows}>
            {cards.map((card, index) => (
              <BingeRowFocus
                key={card.key}
                card={card}
                isPreferred={isOpening && isFirst && index === 0}
                onPress={() => onOpen(card.target)}
                place={`${band}/${card.key}`}
                shelf={band}
              />
            ))}
          </View>
        </FocusBand>
      </ShelfSlot>
    )
  )
}

/**
 * Home on a TV: shelves down the screen, each a row the remote moves along, never the touch
 * layout made larger. The rows run to the screen's edges, past the title-safe margin the
 * titles keep, and leave room above and below for a card grown by focus.
 */
export const focusShelf: ShelfKit = { Shelves, Shelf, BingeShelf, BingeRows, ShelfPage }

const useStyles = themedStyles((colours) =>
  StyleSheet.create({
    pageOfShelves: { gap: TV_SIZES.space4, paddingVertical: TV_SIZES.space6 },
    pageHeader: { gap: TV_SIZES.space3, paddingHorizontal: TV_GUTTER },
    pageNote: { color: colours.text, fontSize: TV_SIZES.textLg },
    screen: { flex: 1, flexDirection: 'row', backgroundColor: colours.ground },
    ground: { flex: 1, backgroundColor: colours.ground },
    // The first shelf stands at the page's top edge.
    bleeding: { paddingTop: 0 },
    shelves: { gap: TV_SIZES.space4, paddingVertical: TV_SIZES.space6 },
    pillRow: { paddingTop: PILL_TOP, paddingHorizontal: TV_GUTTER },
    pillOver: {
      position: 'absolute',
      top: PILL_TOP,
      left: 0,
      right: 0,
      zIndex: 1,
      elevation: 1,
      paddingHorizontal: TV_GUTTER,
    },
    pageRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: TV_SIZES.space5,
      paddingHorizontal: TV_GUTTER,
    },
    pageTitle: { color: colours.text, fontSize: TV_SIZES.textXl, fontWeight: 'bold' },
    notice: { color: colours.muted, fontSize: TV_SIZES.textLg, paddingHorizontal: TV_GUTTER },
    shelf: { gap: TV_SIZES.space1 },
    titleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: TV_SIZES.space3,
      paddingHorizontal: TV_GUTTER,
    },
    shelfTitle: { color: colours.text, fontSize: TV_SIZES.textXl, fontWeight: 'bold' },
    seeAll: {
      paddingHorizontal: TV_SIZES.space2,
      paddingVertical: TV_SIZES.space0,
      borderRadius: TV_SIZES.radius,
      borderWidth: TV_SIZES.tvFocusRing,
      borderColor: 'transparent',
    },
    focusedLink: { borderColor: colours.text, backgroundColor: colours.quiet },
    seeAllLabel: { color: colours.muted, fontSize: TV_SIZES.textLg, fontWeight: '600' },
    focusedLabel: { color: colours.text },
    row: {
      gap: TV_SIZES.space5,
      paddingHorizontal: TV_GUTTER,
      paddingVertical: TV_SIZES.space4,
    },
    bingeRows: { gap: TV_SIZES.space4, marginHorizontal: TV_GUTTER, paddingTop: TV_SIZES.space1 },
    grid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: TV_SIZES.space5,
      marginHorizontal: TV_GUTTER,
      paddingVertical: TV_SIZES.space4,
    },
  }),
)
