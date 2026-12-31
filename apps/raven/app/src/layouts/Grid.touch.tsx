import { JUMP_SCALE_LABELS, type JumpScale } from '@raven/core'
import { type ComponentType, useState } from 'react'
import { FlatList, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { Icon } from '@raven/native'
import { useTouchCard } from '@/cardMenu/useTouchCard'
import { Text, TEXT_VARIANTS } from '@/layouts/Text'
import { CARD_SHAPES, type CardShape, type ShelfCard, cardLabelOf } from '@/queries/cards'
import { CARD_FACES, type SizedFace, isReadCell } from '@/queries/libraryGrid'
import { scoreOnlyOf } from '@/queries/sortBadge'
import { CardPicture, pictureHeightOf } from '@/layouts/Card'
import { RatingBadge } from '@/layouts/RatingBadge'
import { RowRatings, rowRatingsHeightOf } from '@/layouts/RatingPanel'
import { SCROLL_EVERY_MS, ScrollHomeButton, useScrollHome } from '@/layouts/ScrollHome.touch'
import { ghostRowOf } from '@/layouts/GridMore'
import { TouchGridMore } from '@/layouts/GridMore.touch'
import { SectionHeading, TouchCardsFrame } from '@/layouts/GridShelf.touch'
import { GRID_HEADERS, gridHeaderKindOf } from '@/layouts/GridHeader.touch'
import { PageRail, RAIL_GAP, RAIL_WIDTH } from '@/layouts/LibraryPages.touch'
import { LIBRARY_LAYOUTS } from '@/layouts/libraryLayout'
import { TouchNav } from '@/layouts/TouchNav'
import { TouchCard, touchRowCaptionHeightOf } from '@/layouts/TouchCard'
import { useCardsReached, useRowSpan } from '@/layouts/cardsReached'
import { PanelFace, type PanelScale, panelHeightOf } from '@/layouts/PanelCard'
import {
  studioTileLabelOf,
  StudioTile,
  type StudioTileScale,
  studioTileHeightOf,
} from '@/layouts/StudioTile'
import { captionedPosterLeastOf } from '@/layouts/captionedPosters'
import { fitJumpMarks, stripWidthOf } from '@/layouts/jumpMarks'
import { type RowLook, rowLineOf, rowLookOf } from '@/layouts/rowLooks'
import { SCREEN_CLASSES, type ScreenClass, screenClassOf } from '@/layouts/screenSizes'
import {
  type GridCellProps as ScaffoldCellProps,
  type GridRowPartProps as ScaffoldRowProps,
  gridScaffoldFor,
} from '@/layouts/gridScaffold'
import { LINE_RATIO, linesHeightOf } from '@/layouts/textHeights'
import {
  CARD_LAYOUTS,
  CHEVRONS,
  type CardLayout,
  type GridKit,
  type GridProps,
  headingLabelOf,
} from '@/layouts/gridKit'
import {
  type CardRun,
  GRID_ROWS,
  type GridRow,
  type GridRowKind,
  gridColumnsOf,
} from '@/layouts/gridRows'
import { useGrid } from '@/layouts/useGrid'
import { useReduceMotion } from '@/stores/reduceMotion'
import { OPACITIES, SIZES } from '@/theme/appTheme'
import { themedStyles, useTheme } from '@/theme/useTheme'

const GUTTER = SIZES.space3
const GAP = SIZES.space3
const ROW_GAP = SIZES.space4

type LeastWidthOfProps = { shape: CardShape; screen: ScreenClass }

// The narrowest poster a row holds on each class of screen, as the web's grid has it.
const LEAST_POSTER_WIDTHS = {
  [SCREEN_CLASSES.phone]: 128,
  [SCREEN_CLASSES.tablet]: 150,
  [SCREEN_CLASSES.wide]: 168,
} as const satisfies Record<ScreenClass, number>

// The narrowest card a row holds, as the web's grid has it: posters narrower on a narrower screen.
const leastWidthOf = ({ shape, screen }: LeastWidthOfProps): number => {
  if (shape === CARD_SHAPES.wide) return 240
  return LEAST_POSTER_WIDTHS[screen]
}

// A panel is at least the web's wide show card's 17.5rem, so an iPad holds three or four and a phone one.
const LEAST_PANEL_WIDTH = 280

// A panel under the thumb, the web's wide show card: a 6rem poster, its padding and its words.
const PANEL_SCALE = {
  poster: 96,
  padding: SIZES.space3,
  gap: SIZES.space3,
  radius: SIZES.radiusLg,
  posterRadius: SIZES.radius,
  title: SIZES.textLg,
  line: SIZES.textXs,
} as const satisfies PanelScale

// A studio's tile: its logo over what it holds.
const STUDIO_SCALE = {
  height: 132,
  padding: SIZES.space3,
  gap: SIZES.space3,
  radius: SIZES.radiusLg,
  logo: { width: 128, height: 52 },
  count: SIZES.textXs,
} as const satisfies StudioTileScale

// The narrowest a panel or a studio's tile stands on each class of screen; a phone held upright has two tiles across.
const LEAST_FACE_WIDTHS = {
  [CARD_FACES.panels]: {
    [SCREEN_CLASSES.phone]: LEAST_PANEL_WIDTH,
    [SCREEN_CLASSES.tablet]: LEAST_PANEL_WIDTH,
    [SCREEN_CLASSES.wide]: LEAST_PANEL_WIDTH,
  },
  [CARD_FACES.studios]: {
    [SCREEN_CLASSES.phone]: 132,
    [SCREEN_CLASSES.tablet]: 168,
    [SCREEN_CLASSES.wide]: 168,
  },
} as const satisfies Record<SizedFace, Record<ScreenClass, number>>

type LeastOfProps = { run: CardRun; look: RowLook | null; screen: ScreenClass }

// The narrowest a run's card stands: a panel's, a studio's, a row's, or its shape's.
const leastOf = ({ run, look, screen }: LeastOfProps): number => {
  if (run.faces !== CARD_FACES.cards) return LEAST_FACE_WIDTHS[run.faces][screen]
  return look === null ? leastWidthOf({ shape: run.shape, screen }) : look.least
}

// How tall a bucket's heading row stands: a finger's reach, or its title at the viewer's size.
const headerHeightOf = (fontScale: number): number =>
  Math.max(SIZES.fieldHeight, linesHeightOf({ sizes: [SIZES.textLg], fontScale })) + SIZES.space2

type StripRoomOfProps = { jump: JumpScale | null; fontScale: number }

// How wide the jump strip stands at the right edge, and so the room the cards leave it.
const stripRoomOf = ({ jump, fontScale }: StripRoomOfProps): number =>
  jump === null
    ? 0
    : stripWidthOf({
        scale: jump,
        labelSize: SIZES.textXs * fontScale,
        padding: SIZES.space0,
        least: SIZES.space5,
      })

type RowCardProps = {
  card: ShelfCard
  look: RowLook
  onPress: () => void
}

/**
 * A card of the list or tiles view: a row of words, with its picture in the tiles view; a long
 * press opens its menu. Its score's badge stands after its line where the look says the facts,
 * and on a phone while the library is sorted by rating.
 */
const RowCard = ({ card, look, onPress }: RowCardProps) => {
  const styles = useStyles()
  const text = useTheme((theme) => theme.palette.text)
  const { onLongPress, menu } = useTouchCard({ card })
  const line = rowLineOf({ card, look })
  const sorted = scoreOnlyOf(card.sortBadge)
  const score = (look.hasFacts ? card.rowScore : sorted?.score) ?? null
  return (
    <Pressable
      accessibilityLabel={cardLabelOf({ card, badge: sorted })}
      accessibilityRole="button"
      onLongPress={onLongPress}
      onPress={onPress}
      style={({ pressed }) => [styles.rowCard, { gap: look.gap }, pressed && styles.pressed]}
    >
      {look.pictures !== null && (
        // A tile's words sit beside it, so it wears no title art.
        <CardPicture card={{ ...card, logo: null }} width={look.pictures[card.shape]} />
      )}
      {!!card.icon && <Icon colour={text} name={card.icon} size={SIZES.textXl} />}
      <View style={styles.words}>
        <Text
          numberOfLines={1}
          style={[styles.rowTitle, { fontSize: look.title, lineHeight: look.title * LINE_RATIO }]}
        >
          {card.title}
        </Text>
        {(line !== null || score !== null) && (
          <View style={styles.rowFacts}>
            {line !== null && (
              <Text
                numberOfLines={1}
                style={[
                  styles.rowLine,
                  { fontSize: look.line, lineHeight: look.line * LINE_RATIO },
                ]}
              >
                {line}
              </Text>
            )}
            {score !== null && <RatingBadge line={look.line} rating={score} />}
          </View>
        )}
        <RowRatings card={card} sizes={SIZES} />
      </View>
      {menu}
    </Pressable>
  )
}

type JumpStripProps = {
  jump: JumpScale
  room: number
  fontScale: number
  onJump: (keys: ReadonlySet<string>) => void
}

/**
 * A strip down the right edge, as the web's, of the steps the order runs through, fitted to
 * the `room` it has: each step as tall as fits, or neighbouring steps gathered into one where
 * they cannot all be pressed, as on a phone held sideways.
 */
const JumpStrip = ({ jump, room, fontScale, onJump }: JumpStripProps) => {
  const labelHeight = linesHeightOf({ sizes: [SIZES.textXs], fontScale })
  const styles = useStyles()
  const unit = jump.unit === null ? 0 : labelHeight
  const { height, marks } = fitJumpMarks({ scale: jump, room: room - unit, labelHeight })
  return (
    <View accessibilityLabel={JUMP_SCALE_LABELS[jump.field]} style={styles.strip}>
      {jump.unit !== null && <Text style={styles.unit}>{jump.unit}</Text>}
      {marks.map((mark) => (
        <Pressable
          key={mark.key}
          accessibilityLabel={mark.name}
          accessibilityRole="button"
          accessibilityState={{ disabled: mark.keys === null }}
          disabled={mark.keys === null}
          hitSlop={{ left: SIZES.space2 }}
          onPress={() => mark.keys !== null && onJump(mark.keys)}
          style={[styles.mark, { height }]}
        >
          <Text style={[styles.markLabel, mark.keys === null && styles.markEmpty]}>
            {mark.label}
          </Text>
        </Pressable>
      ))}
    </View>
  )
}

// What a grid's rows draw from beyond the row itself.
type GridRowContext = {
  view: GridProps['view']
  // The look of the view's rows; null for a view that draws cards.
  rowLook: RowLook | null
  // How tall a studio's tile stands at the viewer's text size.
  studioHeight: number
  gap: number
  heightOf: (row: GridRow) => number
  widthOf: (run: CardRun) => number
  toggle: ReturnType<typeof useGrid>['toggle']
  onOpen: GridProps['onOpen']
}

type GridCellProps = ScaffoldCellProps<GridRowContext>

type RowCellProps = GridCellProps

// A card of the list or tiles view, in its column.
const RowCell = ({ card, width, grid }: RowCellProps) =>
  grid.rowLook !== null && (
    <View style={{ width }}>
      <RowCard card={card} look={grid.rowLook} onPress={() => grid.onOpen(card)} />
    </View>
  )

type CardCellProps = GridCellProps

const CardCell = ({ card, width, grid }: CardCellProps) => (
  <TouchCard card={card} onPress={() => grid.onOpen(card)} width={width} />
)

type PanelCellProps = GridCellProps

// A show as the web's wide show card, pressed to open it; a long press opens its menu.
const PanelCell = ({ card, width, grid }: PanelCellProps) => {
  const styles = useStyles()
  const { onLongPress, menu } = useTouchCard({ card })
  return (
    <Pressable
      accessibilityLabel={cardLabelOf({ card, badge: scoreOnlyOf(card.sortBadge) })}
      accessibilityRole="button"
      onLongPress={onLongPress}
      onPress={() => grid.onOpen(card)}
      style={({ pressed }) => [{ width }, pressed && styles.pressed]}
    >
      <PanelFace card={card} scale={PANEL_SCALE} width={width} />
      {menu}
    </Pressable>
  )
}

type StudioCellProps = GridCellProps

// A studio's tile, pressed to open its page. A studio has no marks, so a long press does nothing.
const StudioCell = ({ card, width, grid }: StudioCellProps) => {
  const styles = useStyles()
  return (
    <Pressable
      accessibilityLabel={studioTileLabelOf(card)}
      accessibilityRole="button"
      onPress={() => grid.onOpen(card)}
      style={({ pressed }) => pressed && styles.pressed}
    >
      <StudioTile card={card} height={grid.studioHeight} scale={STUDIO_SCALE} width={width} />
    </Pressable>
  )
}

const GRID_CELLS = {
  [CARD_LAYOUTS.rows]: RowCell,
  [CARD_LAYOUTS.cards]: CardCell,
  [CARD_LAYOUTS.panels]: PanelCell,
  [CARD_LAYOUTS.studios]: StudioCell,
} as const satisfies Record<CardLayout, ComponentType<GridCellProps>>

type GridRowPartProps<K extends GridRowKind> = ScaffoldRowProps<K, GridRowContext>

type BucketRowProps = GridRowPartProps<typeof GRID_ROWS.header>

// A bucket's heading, pressed to open or fold it.
const BucketRow = ({ row, grid }: BucketRowProps) => {
  const styles = useStyles()
  return (
    <Pressable
      accessibilityLabel={headingLabelOf(row.section)}
      accessibilityRole="button"
      accessibilityState={{ expanded: row.isOpen }}
      onPress={() => grid.toggle(row.key)}
      style={({ pressed }) => [
        styles.bucket,
        { height: grid.heightOf(row) },
        pressed && styles.pressed,
      ]}
    >
      <Text style={styles.chevron}>{row.isOpen ? CHEVRONS.open : CHEVRONS.shut}</Text>
      <Text variant={TEXT_VARIANTS.display} numberOfLines={1} style={styles.bucketTitle}>
        {row.section.title}
      </Text>
      <Text style={styles.count}>{row.section.count}</Text>
    </Pressable>
  )
}

type WayRowProps = GridRowPartProps<typeof GRID_ROWS.way>

// The heading of a section with a page of its own, pressed to open that page.
const WayRow = ({ row, grid }: WayRowProps) => (
  <SectionHeading
    height={grid.heightOf(row)}
    label={row.way.label}
    onPress={() => grid.onOpen(row.way)}
    title={row.title}
  />
)

const GridRowView = gridScaffoldFor<GridRowContext>({
  cells: GRID_CELLS,
  BucketRow,
  WayRow,
  CardsFrame: TouchCardsFrame,
})

// No pages and no actions, one stable list each so a grid handed none keeps the same across renders.
const NO_PAGES: NonNullable<GridProps['pages']> = []
const NO_ACTIONS: NonNullable<GridProps['actions']> = []

// Rows the list draws before it scrolls, React Native's own first batch.
const TOUCH_ROWS_AT_ONCE = 10

/**
 * A library under the thumb: the way back, its name and what it holds, its search box and the
 * pickers, then its cards in as many columns as the screen's width fits, the buckets folded
 * until pressed, and the jump strip along the right edge. Handed pages, as a library's grid
 * is, it lays them and the library's controls out by the window's width (`libraryLayoutOf`): a
 * rail down the left of a wide window, under the way back, with the cards beside it; pills that
 * wrap on a medium one; and one picker on a phone. Nothing in it scrolls sideways.
 */
const Grid = ({
  title,
  icon,
  line,
  notice,
  search,
  toolbar,
  pages = NO_PAGES,
  actions = NO_ACTIONS,
  ends,
  isSearched,
  sections,
  body,
  view,
  jump,
  hasPosterCaptions = false,
  more = null,
  onOpen,
  onBack,
  onCardsReached,
  onCardsShown,
}: GridProps) => {
  const screen = useWindowDimensions()
  const insets = useSafeAreaInsets()
  const styles = useStyles()
  const [headerHeight, setHeaderHeight] = useState(0)
  const header = gridHeaderKindOf({ pages, width: screen.width })
  // A wide library keeps the way back in a bar over its rail and its list, so neither scrolls under it.
  const hasRail = header === LIBRARY_LAYOUTS.rail
  const Header = GRID_HEADERS[header]
  const paddingTop = insets.top + SIZES.space2
  const listTop = hasRail ? 0 : paddingTop
  // How far down the list its first row starts: its padding, then the header.
  const top = listTop + headerHeight
  /**
   * The strip's slot runs between the top and bottom insets; until it is laid out, that is
   * the window's height between them.
   */
  const [stripRoom, setStripRoom] = useState<number | null>(null)
  /**
   * The side insets keep the cards and the strip clear of the Dynamic Island and the corners
   * of a phone held sideways.
   */
  const left = GUTTER + insets.left
  const stripWidth = stripRoomOf({ jump, fontScale: screen.fontScale })
  const right = GUTTER + stripWidth + insets.right
  const screenClass = screenClassOf(screen)
  const rowLook = rowLookOf({ view, screenClass })
  // What the list keeps for itself, across: the window but its gutters and, on a wide one, the rail.
  const room = screen.width - left - right - (hasRail ? RAIL_WIDTH + RAIL_GAP : 0)
  const { columnsOf, widthOf } = gridColumnsOf({
    room,
    gap: GAP,
    leastOf: (run) =>
      hasPosterCaptions && rowLook === null
        ? captionedPosterLeastOf({ room, gap: GAP })
        : leastOf({ run, look: rowLook, screen: screenClass }),
  })
  const studioHeight = studioTileHeightOf({ scale: STUDIO_SCALE, fontScale: screen.fontScale })
  const faceHeights = {
    [CARD_FACES.panels]:
      panelHeightOf({ scale: PANEL_SCALE, fontScale: screen.fontScale }) + ROW_GAP,
    [CARD_FACES.studios]: studioHeight + GAP,
  } as const satisfies Record<SizedFace, number>
  const heightOf = (row: GridRow): number => {
    if (row.kind !== GRID_ROWS.cards) return headerHeightOf(screen.fontScale)
    if (row.faces !== CARD_FACES.cards) return faceHeights[row.faces]
    if (rowLook !== null) {
      const picture =
        rowLook.pictures === null
          ? 0
          : pictureHeightOf({ shape: row.shape, width: rowLook.pictures[row.shape] })
      const words =
        linesHeightOf({ sizes: [rowLook.title, rowLook.line], fontScale: screen.fontScale }) +
        rowRatingsHeightOf({
          cards: row.cards.filter(isReadCell),
          sizes: SIZES,
          fontScale: screen.fontScale,
        })
      return Math.max(picture, words) + SIZES.space2 * 2
    }
    return (
      pictureHeightOf({ shape: row.shape, width: widthOf(row) }) +
      touchRowCaptionHeightOf({
        cells: row.cards,
        width: widthOf(row),
        fontScale: screen.fontScale,
      }) +
      ROW_GAP
    )
  }
  const { lastRow, span, onViewableItemsChanged, showRow } = useRowSpan({
    firstRows: TOUCH_ROWS_AT_ONCE,
  })
  const { list, rows, toggle, jumpTo, getItemLayout } = useGrid({
    sections,
    columnsOf,
    heightOf,
    top,
    onLanded: showRow,
  })
  useCardsReached({ rows, lastRow, span, onCardsReached, onCardsShown })

  type RenderRowProps = { item: GridRow }

  const grid: GridRowContext = {
    view,
    rowLook,
    studioHeight,
    gap: GAP,
    heightOf,
    widthOf,
    toggle,
    onOpen,
  }

  const renderRow = ({ item: row }: RenderRowProps) => <GridRowView grid={grid} row={row} />

  const home = useScrollHome()
  const isReduced = useReduceMotion((motion) => motion.isReduced)

  return (
    <View style={styles.ground}>
      {hasRail && (
        <View style={{ paddingTop, paddingLeft: left, paddingRight: right }}>
          <TouchNav onBack={onBack} />
        </View>
      )}
      <View style={styles.body}>
        {hasRail && <PageRail left={left} pages={pages} />}
        <FlatList
          ref={list}
          contentContainerStyle={{
            paddingTop: listTop,
            paddingBottom: insets.bottom + SIZES.space5,
            paddingLeft: hasRail ? RAIL_GAP : left,
            paddingRight: right,
          }}
          data={rows}
          getItemLayout={getItemLayout}
          keyExtractor={(row) => row.key}
          /**
           * The search box sits in the header: a drag puts its keyboard away, and with the
           * keyboard up a card or the clear button still takes the first tap.
           */
          keyboardDismissMode="on-drag"
          keyboardShouldPersistTaps="handled"
          initialNumToRender={TOUCH_ROWS_AT_ONCE}
          onScroll={home.onScroll}
          onViewableItemsChanged={onViewableItemsChanged}
          scrollEventThrottle={SCROLL_EVERY_MS}
          ListHeaderComponent={
            <View
              onLayout={({ nativeEvent }) => setHeaderHeight(nativeEvent.layout.height)}
              style={styles.header}
            >
              <Header
                actions={actions}
                ends={ends}
                icon={icon}
                isSearched={isSearched}
                line={line}
                notice={notice}
                onBack={onBack}
                pages={pages}
                room={room}
                search={search}
                title={title}
                toolbar={toolbar}
              />
            </View>
          }
          ListFooterComponent={
            <>
              {body}
              {more !== null && (
                <TouchGridMore ghosts={ghostRowOf({ columnsOf, widthOf, gap: GAP })} more={more} />
              )}
            </>
          }
          renderItem={renderRow}
          style={styles.ground}
        />
      </View>
      <ScrollHomeButton
        isAway={home.isAway}
        onPress={() => list.current?.scrollToOffset({ offset: 0, animated: !isReduced })}
      />
      {jump !== null && (
        <View
          onLayout={({ nativeEvent }) => setStripRoom(nativeEvent.layout.height)}
          pointerEvents="box-none"
          style={[
            styles.stripSlot,
            { top: insets.top, bottom: insets.bottom, right: insets.right, width: stripWidth },
          ]}
        >
          <JumpStrip
            fontScale={screen.fontScale}
            jump={jump}
            onJump={jumpTo}
            room={stripRoom ?? screen.height - insets.top - insets.bottom}
          />
        </View>
      )}
    </View>
  )
}

// A library on a phone or tablet.
export const touchGrid: GridKit = { Grid, hasFinder: false }

const useStyles = themedStyles((colours) =>
  StyleSheet.create({
    ground: { flex: 1, backgroundColor: colours.ground },
    body: { flex: 1, flexDirection: 'row' },
    header: { gap: SIZES.space2, paddingBottom: SIZES.space4 },
    pressed: { opacity: OPACITIES.pressed },
    bucket: { flexDirection: 'row', alignItems: 'center', gap: SIZES.space1 },
    chevron: { color: colours.muted, fontSize: SIZES.text, width: SIZES.space3 },
    bucketTitle: {
      flexShrink: 1,
      color: colours.text,
      fontSize: SIZES.textLg,
      lineHeight: SIZES.textLg * LINE_RATIO,
      fontWeight: 'bold',
    },
    count: { color: colours.muted, fontSize: SIZES.textSm },
    rowCard: { flexDirection: 'row', alignItems: 'center', paddingVertical: SIZES.space2 },
    words: { flex: 1 },
    // A row's gap and type sizes are its look's, set where the row is drawn.
    rowTitle: { color: colours.text },
    rowFacts: { flexDirection: 'row', alignItems: 'center', gap: SIZES.space2 },
    rowLine: { flexShrink: 1, color: colours.muted },
    stripSlot: { position: 'absolute', justifyContent: 'center' },
    strip: { alignItems: 'stretch' },
    unit: { color: colours.muted, fontSize: SIZES.textXs, lineHeight: SIZES.textXs * LINE_RATIO },
    mark: {
      alignItems: 'center',
      justifyContent: 'center',
    },
    markLabel: {
      color: colours.muted,
      fontSize: SIZES.textXs,
      lineHeight: SIZES.textXs * LINE_RATIO,
      fontWeight: '600',
    },
    markEmpty: { color: colours.line },
  }),
)
