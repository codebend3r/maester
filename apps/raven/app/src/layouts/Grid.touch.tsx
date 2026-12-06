import { JUMP_SCALE_LABELS, type JumpScale } from '@raven/core'
import { type ComponentType, useState } from 'react'
import { FlatList, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { KeyedView, type ViewOf, type ViewsOf } from '@raven/ui/headless'

import { Icon } from '@raven/native'
import { useTouchCard } from '@/cardMenu/useTouchCard'
import { Text, TEXT_VARIANTS } from '@/layouts/Text'
import { CARD_SHAPES, type CardShape, type ShelfCard, cardLabelOf } from '@/queries/cards'
import { type GridCell, isReadCell, isWaitingCell } from '@/queries/libraryGrid'
import { CardPicture, pictureHeightOf } from '@/layouts/Card'
import { Chip } from '@/layouts/Chip.touch'
import { RowRatings, rowRatingsHeightOf } from '@/layouts/RatingPanel'
import { SCROLL_EVERY_MS, ScrollHomeButton, useScrollHome } from '@/layouts/ScrollHome.touch'
import { TouchNav } from '@/layouts/TouchNav'
import { TouchLoadingInline } from '@/layouts/Loading.touch'
import { loadingLabelOf, noticeWordsOf } from '@/layouts/loadingKit'
import { TouchCard, isCaptionless, touchCaptionHeightOf } from '@/layouts/TouchCard'
import { useCardsReached, useRowSpan } from '@/layouts/cardsReached'
import { PanelFace, type PanelScale, panelHeightOf } from '@/layouts/PanelCard'
import { fitJumpMarks } from '@/layouts/jumpMarks'
import { type RowLook, rowLineOf, rowLookOf } from '@/layouts/rowLooks'
import { BREAKPOINTS } from '@/layouts/screenSizes'
import { LINE_RATIO, linesHeightOf } from '@/layouts/textHeights'
import {
  CARD_LAYOUTS,
  CHEVRONS,
  type CardLayout,
  type GridKit,
  type GridProps,
  cardLayoutOf,
  headingLabelOf,
} from '@/layouts/gridKit'
import {
  type CardRun,
  GRID_ROWS,
  type GridRow,
  type GridRowKind,
  type GridRowOf,
  gridColumnsOf,
} from '@/layouts/gridRows'
import { useGrid } from '@/layouts/useGrid'
import { useReduceMotion } from '@/stores/reduceMotion'
import { OPACITIES, SIZES } from '@/theme/appTheme'
import { themedStyles, useTheme } from '@/theme/useTheme'

// How wide the library's icon stands beside its name.
const TITLE_ICON = SIZES.textXl * 1.25

const GUTTER = SIZES.space3
const GAP = SIZES.space3
const ROW_GAP = SIZES.space4

type LeastWidthOfProps = { shape: CardShape; screen: number }

// The narrowest card a row holds, as the web's grid has it: posters narrower on a narrower screen.
const leastWidthOf = ({ shape, screen }: LeastWidthOfProps): number => {
  if (shape === CARD_SHAPES.wide) return 240
  if (screen <= BREAKPOINTS.tablet) return 128
  return screen <= BREAKPOINTS.wide ? 150 : 168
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

type LeastOfProps = { run: CardRun; look: RowLook | null; screen: number }

// The narrowest a run's card stands: a panel's, a row's, or its shape's.
const leastOf = ({ run, look, screen }: LeastOfProps): number => {
  if (run.hasPanels) return LEAST_PANEL_WIDTH
  return look === null ? leastWidthOf({ shape: run.shape, screen }) : look.least
}

// How tall a bucket's heading row stands: a finger's reach, or its title at the viewer's size.
const headerHeightOf = (fontScale: number): number =>
  Math.max(SIZES.fieldHeight, linesHeightOf({ sizes: [SIZES.textLg], fontScale })) + SIZES.space2

// How wide the jump strip stands at the right edge, and so the room the cards leave it.
const STRIP_WIDTH = SIZES.space5

type RowCardProps = {
  card: ShelfCard
  look: RowLook
  onPress: () => void
}

// A card of the list or tiles view: a row of words, with its picture in the tiles view; a long press opens its menu.
const RowCard = ({ card, look, onPress }: RowCardProps) => {
  const styles = useStyles()
  const text = useTheme((theme) => theme.palette.text)
  const { onLongPress, menu } = useTouchCard({ card })
  const line = rowLineOf({ card, look })
  return (
    <Pressable
      accessibilityLabel={cardLabelOf({ card })}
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
        {line !== null && (
          <Text
            numberOfLines={1}
            style={[styles.rowLine, { fontSize: look.line, lineHeight: look.line * LINE_RATIO }]}
          >
            {line}
          </Text>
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
  heightOf: (row: GridRow) => number
  widthOf: (run: CardRun) => number
  toggle: ReturnType<typeof useGrid>['toggle']
  onOpen: GridProps['onOpen']
}

type GridCellProps = { card: ShelfCard; width: number; grid: GridRowContext }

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
      accessibilityLabel={cardLabelOf({ card })}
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

const GRID_CELLS = {
  [CARD_LAYOUTS.rows]: RowCell,
  [CARD_LAYOUTS.cards]: CardCell,
  [CARD_LAYOUTS.panels]: PanelCell,
} as const satisfies Record<CardLayout, ComponentType<GridCellProps>>

type ReadSlotProps = GridCellProps & { layout: CardLayout }

// A card that is read, drawn as its run lays cards out.
const ReadSlot = ({ layout, ...cell }: ReadSlotProps) => {
  const Cell = GRID_CELLS[layout]
  return <Cell {...cell} />
}

type WaitingSlotProps = { width: number }

// A place whose page is not read yet: an empty card its width in a row its height, so nothing moves as it fills.
const WaitingSlot = ({ width }: WaitingSlotProps) => <View style={{ width }} />

// What a place in a row draws: its card once read, the empty card until then.
const SLOT_KINDS = { read: 'read', waiting: 'waiting' } as const

type SlotViewsProps = {
  [SLOT_KINDS.read]: ReadSlotProps
  [SLOT_KINDS.waiting]: WaitingSlotProps
}

const SLOT_VIEWS = {
  [SLOT_KINDS.read]: ReadSlot,
  [SLOT_KINDS.waiting]: WaitingSlot,
} as const satisfies ViewsOf<SlotViewsProps>

type SlotViewOfProps = { cell: GridCell; width: number; grid: GridRowContext; layout: CardLayout }

const slotViewOf = ({ cell, width, grid, layout }: SlotViewOfProps): ViewOf<SlotViewsProps> =>
  isWaitingCell(cell)
    ? { key: SLOT_KINDS.waiting, props: { width } }
    : { key: SLOT_KINDS.read, props: { card: cell, width, grid, layout } }

type GridRowPartProps<K extends GridRowKind> = { row: GridRowOf<K>; grid: GridRowContext }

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

type CardsRowProps = GridRowPartProps<typeof GRID_ROWS.cards>

// A run of cards across the grid.
const CardsRow = ({ row, grid }: CardsRowProps) => {
  const styles = useStyles()
  const layout = cardLayoutOf({ view: grid.view, hasPanels: row.hasPanels })
  const width = grid.widthOf(row)
  return (
    <View style={[styles.cards, { height: grid.heightOf(row) }]}>
      {row.cards.map((cell) => (
        <KeyedView<SlotViewsProps>
          key={cell.key}
          view={slotViewOf({ cell, width, grid, layout })}
          views={SLOT_VIEWS}
        />
      ))}
    </View>
  )
}

// Each row kind's view props, or only `Keys`' for a builder generic over the kind.
type GridRowViewsProps<Keys extends GridRowKind = GridRowKind> = {
  [K in Keys]: GridRowPartProps<K>
}

const GRID_ROW_VIEWS = {
  [GRID_ROWS.header]: BucketRow,
  [GRID_ROWS.cards]: CardsRow,
} as const satisfies ViewsOf<GridRowViewsProps>

type GridRowViewOfProps<K extends GridRowKind> = GridRowPartProps<K> & { kind: K }

// A row of the grid as its kind's view, so each view is handed its own kind of row.
const gridRowViewOf = <K extends GridRowKind>({
  kind,
  row,
  grid,
}: GridRowViewOfProps<K>): ViewOf<GridRowViewsProps<K>, K> => ({ key: kind, props: { row, grid } })

// No tabs, one stable list so a grid handed none keeps the same one across renders.
const NO_TABS: NonNullable<GridProps['tabs']> = []

// Rows the list draws before it scrolls, React Native's own first batch.
const TOUCH_ROWS_AT_ONCE = 10

/**
 * A library under the thumb: the way back, its name and what it holds, its search box and the
 * pickers, then its cards in as many columns as the screen's width fits, the buckets folded
 * until pressed, and the jump strip along the right edge. Handed tabs, as an iPad's library is,
 * it draws them at the right of its name's row.
 */
const Grid = ({
  title,
  icon,
  line,
  notice,
  search,
  toolbar,
  tabs = NO_TABS,
  sections,
  view,
  jump,
  onOpen,
  onBack,
  onCardsReached,
  onCardsShown,
}: GridProps) => {
  const screen = useWindowDimensions()
  const insets = useSafeAreaInsets()
  const styles = useStyles()
  const text = useTheme((theme) => theme.palette.text)
  const noticeWords = noticeWordsOf(notice)
  const loading = loadingLabelOf(notice)
  const [headerHeight, setHeaderHeight] = useState(0)
  const paddingTop = insets.top + SIZES.space2
  // How far down the list its first row starts: its padding, then the header.
  const top = paddingTop + headerHeight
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
  const right = GUTTER + (jump === null ? 0 : STRIP_WIDTH) + insets.right
  const rowLook = rowLookOf(view)
  const { columnsOf, widthOf } = gridColumnsOf({
    room: screen.width - left - right,
    gap: GAP,
    leastOf: (run) => leastOf({ run, look: rowLook, screen: screen.width }),
  })
  const heightOf = (row: GridRow): number => {
    if (row.kind === GRID_ROWS.header) return headerHeightOf(screen.fontScale)
    if (row.hasPanels) {
      return panelHeightOf({ scale: PANEL_SCALE, fontScale: screen.fontScale }) + ROW_GAP
    }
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
      (row.cards.every((cell) => isReadCell(cell) && isCaptionless(cell))
        ? 0
        : touchCaptionHeightOf(screen.fontScale)) +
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

  const grid: GridRowContext = { view, rowLook, heightOf, widthOf, toggle, onOpen }

  const renderRow = ({ item: row }: RenderRowProps) => (
    <KeyedView<GridRowViewsProps>
      view={gridRowViewOf({ grid, kind: row.kind, row })}
      views={GRID_ROW_VIEWS}
    />
  )

  const home = useScrollHome()
  const isReduced = useReduceMotion((motion) => motion.isReduced)

  return (
    <View style={styles.ground}>
      <FlatList
        ref={list}
        contentContainerStyle={{
          paddingTop,
          paddingBottom: insets.bottom + SIZES.space5,
          paddingLeft: left,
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
            <TouchNav onBack={onBack} search={search} />
            <View style={styles.titleRow}>
              {icon !== null && <Icon colour={text} name={icon} size={TITLE_ICON} />}
              <Text variant={TEXT_VARIANTS.display} accessibilityRole="header" style={styles.title}>
                {title}
              </Text>
              {tabs.length > 0 && (
                <View accessibilityRole="tablist" style={styles.tabs}>
                  {tabs.map((tab) => (
                    <Chip
                      key={tab.key}
                      icon={tab.icon}
                      isOn={tab.isOn}
                      label={tab.label}
                      onPress={tab.onPress}
                      text={tab.label}
                    />
                  ))}
                </View>
              )}
            </View>
            {/* The buttons stay put as a page switches: the line, whose length changes with the page, sits under them. */}
            <View style={styles.toolbar}>{toolbar}</View>
            {line !== null && <Text style={styles.line}>{line}</Text>}
            {noticeWords !== null && <Text style={styles.notice}>{noticeWords}</Text>}
            {loading !== null && <TouchLoadingInline label={loading} />}
          </View>
        }
        renderItem={renderRow}
        style={styles.ground}
      />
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
            { top: insets.top, bottom: insets.bottom, right: insets.right },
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
export const touchGrid: GridKit = { Grid }

const useStyles = themedStyles((colours) =>
  StyleSheet.create({
    ground: { flex: 1, backgroundColor: colours.ground },
    header: { gap: SIZES.space2, paddingBottom: SIZES.space4 },
    titleRow: { flexDirection: 'row', alignItems: 'center', gap: SIZES.space2 },
    title: { flex: 1, color: colours.text, fontSize: SIZES.textXl, fontWeight: 'bold' },
    tabs: { flexDirection: 'row', alignItems: 'center', gap: SIZES.space1 },
    line: { color: colours.muted, fontSize: SIZES.textSm },
    toolbar: { flexDirection: 'row', flexWrap: 'wrap', gap: SIZES.space1 },
    notice: { color: colours.muted, fontSize: SIZES.text },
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
    cards: { flexDirection: 'row', gap: GAP },
    rowCard: { flexDirection: 'row', alignItems: 'center', paddingVertical: SIZES.space2 },
    words: { flex: 1 },
    // A row's gap and type sizes are its look's, set where the row is drawn.
    rowTitle: { color: colours.text, fontWeight: '600' },
    rowLine: { color: colours.muted },
    stripSlot: { position: 'absolute', width: STRIP_WIDTH, justifyContent: 'center' },
    strip: { alignItems: 'center' },
    unit: { color: colours.muted, fontSize: SIZES.textXs, lineHeight: SIZES.textXs * LINE_RATIO },
    mark: {
      minWidth: STRIP_WIDTH,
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
