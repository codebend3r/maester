import { LIBRARY_VIEWS, type LibraryView } from '@raven/core'
import { type ComponentRef, type ComponentType, useMemo, useRef, useState } from 'react'
import { FlatList, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native'

import { Icon } from '@raven/native'
import { useTvCard } from '@/cardMenu/useTvCard'
import { Text, TEXT_VARIANTS } from '@/layouts/Text'
import { type ShelfCard, cardLabelOf } from '@/queries/cards'
import { scoreOnlyOf } from '@/queries/sortBadge'
import {
  type GridCellProps as ScaffoldCellProps,
  type GridRowPartProps as ScaffoldRowProps,
  gridScaffoldFor,
} from '@/layouts/gridScaffold'
import { CardPicture } from '@/layouts/Card'
import { FocusCard, TV_WATCHED_BADGE } from '@/layouts/FocusCard'
import { useCardsReached, useRowSpan } from '@/layouts/cardsReached'
import { studioTileLabelOf, StudioTile } from '@/layouts/StudioTile'
import { RatingBadge } from '@/layouts/RatingBadge'
import { RowRatings } from '@/layouts/RatingPanel'
import { FocusLoadingLayer } from '@/layouts/Loading.focus'
import { loadingLabelOf, noticeWordsOf } from '@/layouts/loadingKit'
import { ghostRowOf } from '@/layouts/GridMore'
import { FocusGridMore } from '@/layouts/GridMore.focus'
import { GridBackdrop } from '@/layouts/GridBackdrop.focus'
import { JumpRail } from '@/layouts/JumpRail.focus'
import { cardPlacesOf, railKeyOf } from '@/layouts/jumpRail'
import { GridHeader } from '@/layouts/GridHeader.focus'
import { FocusCardsFrame, SectionHeading } from '@/layouts/GridShelf.focus'
import { useAppPrefs } from '@/stores/appPrefs'
import { useGridFocus } from '@/stores/gridFocus'
import { LINE_RATIO } from '@/layouts/textHeights'
import {
  CARD_LAYOUTS,
  CHEVRONS,
  type CardLayout,
  GRID_MORES,
  type GridKit,
  type GridMore,
  type GridProps,
  headingLabelOf,
  isRowView,
} from '@/layouts/gridKit'
import { type CardRun, GRID_ROWS, type GridRow, type GridRowKind } from '@/layouts/gridRows'
import { type JumpFocus, useJumpFocus } from '@/layouts/useJumpFocus'
import { useGrid } from '@/layouts/useGrid'
import { useGridJumps } from '@/layouts/useGridJumps'
import { TV_GUTTER, TV_SIZES } from '@/theme/tvSizes'
import { themedStyles, useTheme } from '@/theme/useTheme'
import {
  GRID_ROWS_AT_ONCE,
  RAIL_EDGE,
  STUDIO_SCALE,
  TILE_WIDTHS,
  focusGridMetricsOf,
  gridEndOf,
} from '@/layouts/gridSizes.focus'

// Screens of rows kept drawn: the one in view and one above and below it.
const GRID_WINDOW = 3

type RowCardProps = {
  card: ShelfCard
  hasPicture: boolean
  isPreferred: boolean
  isMarked: boolean
  jump: JumpFocus | null
  onFocused: () => void
  onPress: () => void
}

/**
 * A card of the list or tiles view, the remote's to move to: a row of words, ringed while
 * focused. It takes the focus back when the page it opened goes back, as a `FocusCard` does,
 * and select held down opens its menu of marks as on one. In a library sorted by rating its
 * score's badge stands after its line, which says any other value itself.
 */
const RowCard = ({
  card,
  hasPicture,
  isPreferred,
  isMarked,
  jump,
  onFocused,
  onPress,
}: RowCardProps) => {
  const pressable = useRef<ComponentRef<typeof Pressable>>(null)
  const styles = useStyles()
  const text = useTheme((theme) => theme.palette.text)
  useJumpFocus({ jump, view: pressable })
  const tvCard = useTvCard({ card, place: card.key, view: pressable, onFocused, onPress })
  const score = scoreOnlyOf(card.sortBadge)
  return (
    <Pressable
      ref={pressable}
      accessibilityLabel={cardLabelOf({ card, badge: score })}
      accessibilityRole="button"
      hasTVPreferredFocus={isPreferred}
      onBlur={tvCard.onBlur}
      onFocus={tvCard.onFocus}
      onPress={tvCard.onPress}
      style={({ focused }) => [styles.rowCard, (focused || isMarked) && styles.focused]}
    >
      {hasPicture && (
        <CardPicture
          badge={TV_WATCHED_BADGE}
          card={card}
          radius={TV_SIZES.radius}
          width={TILE_WIDTHS[card.shape]}
        />
      )}
      {!!card.icon && <Icon colour={text} name={card.icon} size={TV_SIZES.textXl} />}
      <View style={styles.words}>
        <Text numberOfLines={1} style={styles.rowTitle}>
          {card.title}
        </Text>
        {(card.line !== null || score !== null) && (
          <View style={styles.rowFacts}>
            {card.line !== null && (
              <Text numberOfLines={1} style={styles.rowLine}>
                {card.line}
              </Text>
            )}
            {score !== null && <RatingBadge line={TV_SIZES.text} rating={score.score} />}
          </View>
        )}
        <RowRatings card={card} sizes={TV_SIZES} />
      </View>
      {tvCard.menu}
    </Pressable>
  )
}

// What a grid's rows draw from beyond the row itself.
type GridRowContext = {
  view: LibraryView
  preferred: string | null
  gap: number
  heightOf: (row: GridRow) => number
  widthOf: (run: CardRun) => number
  // How tall a studio's tile stands at the viewer's text size.
  studioHeight: number
  jumpOf: (card: ShelfCard) => JumpFocus | null
  // The card the jump rail would land on, ringed while the remote is on the rail; null while it is not.
  marked: string | null
  toggle: ReturnType<typeof useGrid>['toggle']
  settle: () => void
  onOpen: GridProps['onOpen']
}

type GridCellProps = ScaffoldCellProps<GridRowContext>

// Tells the page's backdrop and jump rail which card the remote is on.
const noteFocus = (card: ShelfCard): void => useGridFocus.getState().note(card)

type RowCellProps = GridCellProps

// A card of the list or tiles view, in its column.
const RowCell = ({ card, width, grid }: RowCellProps) => (
  <View style={{ width }}>
    <RowCard
      card={card}
      hasPicture={grid.view === LIBRARY_VIEWS.tiles}
      isMarked={card.key === grid.marked}
      isPreferred={card.key === grid.preferred}
      jump={grid.jumpOf(card)}
      onFocused={() => noteFocus(card)}
      onPress={() => grid.onOpen(card)}
    />
  </View>
)

type CardCellProps = GridCellProps

const CardCell = ({ card, width, grid }: CardCellProps) => (
  <FocusCard
    card={card}
    isMarked={card.key === grid.marked}
    isPreferred={card.key === grid.preferred}
    jump={grid.jumpOf(card)}
    onFocused={() => noteFocus(card)}
    onPress={() => grid.onOpen(card)}
    width={width}
  />
)

type StudioCellProps = GridCellProps

/**
 * A studio's tile, the remote's to move to, ringed while focused. It takes the focus back when
 * the studio's page goes back, as a `FocusCard` does.
 */
const StudioCell = ({ card, width, grid }: StudioCellProps) => {
  const pressable = useRef<ComponentRef<typeof Pressable>>(null)
  const styles = useStyles()
  useJumpFocus({ jump: grid.jumpOf(card), view: pressable })
  const tvCard = useTvCard({
    card,
    place: card.key,
    view: pressable,
    onFocused: () => noteFocus(card),
    onPress: () => grid.onOpen(card),
  })
  return (
    <Pressable
      ref={pressable}
      accessibilityLabel={studioTileLabelOf(card)}
      accessibilityRole="button"
      hasTVPreferredFocus={card.key === grid.preferred}
      onBlur={tvCard.onBlur}
      onFocus={tvCard.onFocus}
      onPress={tvCard.onPress}
      style={[styles.studio, tvCard.isFocused && styles.faceFocused]}
    >
      <StudioTile
        card={card}
        height={grid.studioHeight}
        scale={STUDIO_SCALE}
        width={width - 2 * TV_SIZES.tvFocusRing}
      />
    </Pressable>
  )
}

// A library's shows stand as posters from the sofa, where the wide show card of the other apps is too small to read.
const GRID_CELLS = {
  [CARD_LAYOUTS.rows]: RowCell,
  [CARD_LAYOUTS.cards]: CardCell,
  [CARD_LAYOUTS.panels]: CardCell,
  [CARD_LAYOUTS.studios]: StudioCell,
} as const satisfies Record<CardLayout, ComponentType<GridCellProps>>

type GridRowPartProps<K extends GridRowKind> = ScaffoldRowProps<K, GridRowContext>

type BucketRowProps = GridRowPartProps<typeof GRID_ROWS.header>

// A bucket's heading, which the remote presses to open or fold it.
const BucketRow = ({ row, grid }: BucketRowProps) => {
  const styles = useStyles()
  return (
    <View style={[styles.bucketRow, { height: grid.heightOf(row) }]}>
      <Pressable
        accessibilityLabel={headingLabelOf(row.section)}
        accessibilityRole="button"
        accessibilityState={{ expanded: row.isOpen }}
        hasTVPreferredFocus={row.key === grid.preferred}
        onFocus={grid.settle}
        onPress={() => grid.toggle(row.key)}
        style={({ focused }) => [styles.bucket, focused && styles.focused]}
      >
        <Text style={styles.chevron}>{row.isOpen ? CHEVRONS.open : CHEVRONS.shut}</Text>
        <Text variant={TEXT_VARIANTS.display} numberOfLines={1} style={styles.bucketTitle}>
          {row.section.title}
        </Text>
        <Text style={styles.count}>{row.section.count}</Text>
      </Pressable>
    </View>
  )
}

type WayRowProps = GridRowPartProps<typeof GRID_ROWS.way>

// The heading of a section with a page of its own, which the remote presses to open that page.
const WayRow = ({ row, grid }: WayRowProps) => (
  <SectionHeading
    height={grid.heightOf(row)}
    isPreferred={row.key === grid.preferred}
    label={row.way.label}
    onFocused={grid.settle}
    onPress={() => grid.onOpen(row.way)}
    place={row.key}
    title={row.title}
  />
)

const GridRowView = gridScaffoldFor<GridRowContext>({
  cells: GRID_CELLS,
  BucketRow,
  WayRow,
  CardsFrame: FocusCardsFrame,
})

/**
 * A library on a TV. Along the top stand Home, its name and, at the right, a pill for each thing
 * that can be done with what is listed; under them its pages as tabs, and below those the cards,
 * with the jump rail down their right. Behind it all is the picture of the card the remote is on,
 * blurred to its colours. A section with a page of its own is one row under a heading that opens
 * it. A library's own search box is the touch layout's alone, since a TV searches from Home, but
 * for a page with a `finder`, in a band of its own under the name. Focus starts on the first card
 * or heading, and each jump moves it to the card jumped to.
 */
const Grid = ({
  notice,
  sections,
  view,
  jump,
  onOpen,
  hasSizes = !isRowView(view),
  more = null,
  onCardsReached,
  onCardsShown,
  ...header
}: GridProps) => {
  const screen = useWindowDimensions()
  const styles = useStyles()
  const noticeWords = noticeWordsOf(notice)
  const loading = loadingLabelOf(notice)
  const size = useAppPrefs((prefs) => prefs.gridSize)
  const [listHeight, setListHeight] = useState(0)
  const hasRail = jump !== null
  const { gap, studioHeight, columnsOf, widthOf, heightOf } = focusGridMetricsOf({
    size,
    view,
    hasRail,
    screen,
  })
  const { lastRow, span, onViewableItemsChanged, showRow } = useRowSpan({
    firstRows: GRID_ROWS_AT_ONCE,
  })
  const { list, rows, toggle, jumpTo, getItemLayout } = useGrid({
    sections,
    columnsOf,
    heightOf,
    top: 0,
    onLanded: showRow,
  })
  useCardsReached({ rows, lastRow, span, onCardsReached, onCardsShown })
  const { isOpening, settle, preferred, marked, drawn, jumpOf, landOn, leaveRail, preview } =
    useGridJumps({ rows, jumpTo })
  const places = useMemo(() => cardPlacesOf({ sections }), [sections])

  /**
   * Trying again takes its own button away, so the remote goes to the last card read first; with
   * none read, the first to come takes the opening focus.
   */
  const retrying = (failed: GridMore): GridMore =>
    failed.kind === GRID_MORES.failed
      ? {
          ...failed,
          onRetry: () => {
            const last = sections.at(-1)?.cards.at(-1) ?? null
            if (last !== null) landOn(new Set([last.key]))
            failed.onRetry()
          },
        }
      : failed

  type RenderRowProps = { item: GridRow; index: number }

  const grid: GridRowContext = {
    view,
    preferred,
    gap,
    heightOf,
    widthOf,
    studioHeight,
    jumpOf,
    marked,
    toggle,
    settle,
    onOpen,
  }

  /**
   * Android scrolls only as far as the card the remote is on, which stands a little below its row's
   * top, and the next Up then scrolls that little instead of leaving the cards for the tabs.
   */
  const scrollToTop = () => list.current?.scrollToOffset({ offset: 0, animated: true })

  const renderRow = ({ item: row, index }: RenderRowProps) => (
    <View onFocus={index === 0 ? scrollToTop : undefined}>
      <GridRowView grid={grid} row={row} />
    </View>
  )

  return (
    <View style={styles.ground}>
      <GridBackdrop />
      <GridHeader
        {...header}
        hasSizes={hasSizes}
        isEmpty={rows.length === 0 && loading === null}
        isOpening={isOpening}
        notice={noticeWords}
        settle={settle}
      />
      {/* On a TV the fork wraps the list's ScrollView in a TVFocusGuideView that takes no
          style, so `flex` never reaches it: the list is given the height left below the header. */}
      <View
        onLayout={({ nativeEvent }) => setListHeight(nativeEvent.layout.height)}
        style={styles.listSlot}
      >
        {/* Drawn only once it has its height, so the first card mounts asking for the focus,
            which it then takes; a card that mounted without it would not. */}
        {listHeight > 0 && (
          <FlatList
            ref={list}
            contentContainerStyle={[styles.content, { paddingRight: gridEndOf(hasRail) }]}
            data={rows}
            extraData={drawn}
            getItemLayout={getItemLayout}
            keyExtractor={(row) => row.key}
            initialNumToRender={GRID_ROWS_AT_ONCE}
            ListFooterComponent={
              more === null ? undefined : (
                <FocusGridMore
                  ghosts={ghostRowOf({ columnsOf, widthOf, gap })}
                  more={retrying(more)}
                />
              )
            }
            maxToRenderPerBatch={GRID_ROWS_AT_ONCE}
            onViewableItemsChanged={onViewableItemsChanged}
            // Android would detach the rows off the screen, and Up after a jump then scrolls to the row above without landing on it.
            removeClippedSubviews={false}
            renderItem={renderRow}
            style={{ height: listHeight }}
            windowSize={GRID_WINDOW}
          />
        )}
        {jump !== null && (
          <View style={styles.railSlot}>
            <JumpRail
              key={railKeyOf(jump)}
              jump={jump}
              onJump={landOn}
              onLeave={leaveRail}
              onPreview={preview}
              places={places}
            />
          </View>
        )}
      </View>
      {loading !== null && <FocusLoadingLayer label={loading} />}
    </View>
  )
}

// A library on a TV.
export const focusGrid: GridKit = { Grid, hasFinder: true }

const useStyles = themedStyles((colours) =>
  StyleSheet.create({
    ground: { flex: 1, backgroundColor: colours.ground },
    focused: { borderColor: colours.text, backgroundColor: colours.quiet },
    listSlot: { flex: 1, paddingTop: TV_SIZES.space2 },
    railSlot: {
      position: 'absolute',
      top: TV_SIZES.space3,
      right: RAIL_EDGE,
      bottom: TV_SIZES.space5,
    },
    content: { paddingLeft: TV_GUTTER, paddingBottom: TV_SIZES.space6 },
    bucketRow: { justifyContent: 'center' },
    bucket: {
      flexDirection: 'row',
      alignItems: 'center',
      alignSelf: 'flex-start',
      gap: TV_SIZES.space2,
      minHeight: TV_SIZES.controlLarge,
      paddingHorizontal: TV_SIZES.space3,
      borderRadius: TV_SIZES.radius,
      borderWidth: TV_SIZES.tvFocusRing,
      borderColor: 'transparent',
    },
    chevron: { color: colours.muted, fontSize: TV_SIZES.textLg },
    bucketTitle: {
      color: colours.text,
      fontSize: TV_SIZES.textXl,
      lineHeight: TV_SIZES.textXl * LINE_RATIO,
      fontWeight: 'bold',
    },
    count: { color: colours.muted, fontSize: TV_SIZES.textLg },
    studio: {
      borderWidth: TV_SIZES.tvFocusRing,
      borderColor: 'transparent',
      borderRadius: TV_SIZES.radiusLg + TV_SIZES.tvFocusRing,
    },
    faceFocused: { borderColor: colours.text },
    rowCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: TV_SIZES.space3,
      padding: TV_SIZES.space3,
      borderRadius: TV_SIZES.radius,
      borderWidth: TV_SIZES.tvFocusRing,
      borderColor: 'transparent',
    },
    words: { flex: 1 },
    rowTitle: {
      color: colours.text,
      fontSize: TV_SIZES.textLg,
      lineHeight: TV_SIZES.textLg * LINE_RATIO,
    },
    rowFacts: { flexDirection: 'row', alignItems: 'center', gap: TV_SIZES.space2 },
    rowLine: {
      flexShrink: 1,
      color: colours.muted,
      fontSize: TV_SIZES.text,
      lineHeight: TV_SIZES.text * LINE_RATIO,
    },
  }),
)
