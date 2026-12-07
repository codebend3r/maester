import { JUMP_SCALE_LABELS, type JumpScale, LIBRARY_VIEWS, type LibraryView } from '@raven/core'
import { type ComponentRef, type ComponentType, useMemo, useRef, useState } from 'react'
import {
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native'
import { KeyedView, type ViewOf, type ViewsOf } from '@raven/ui/headless'

import { Icon } from '@raven/native'
import { useTvCard } from '@/cardMenu/useTvCard'
import { Text, TEXT_VARIANTS } from '@/layouts/Text'
import { type CardShape, type ShelfCard, cardLabelOf } from '@/queries/cards'
import { type GridCell, isReadCell, isWaitingCell } from '@/queries/libraryGrid'
import { CardPicture, pictureHeightOf } from '@/layouts/Card'
import { FocusCard, focusCaptionHeightOf, TV_WATCHED_BADGE } from '@/layouts/FocusCard'
import { useCardsReached, useRowSpan } from '@/layouts/cardsReached'
import { FocusBand } from '@/layouts/FocusBand'
import { PanelFace, type PanelScale, panelHeightOf } from '@/layouts/PanelCard'
import { RowRatings, rowRatingsHeightOf } from '@/layouts/RatingPanel'
import { HomePlate } from '@/layouts/HomePlate.focus'
import { FocusLoadingLayer } from '@/layouts/Loading.focus'
import { loadingLabelOf, noticeWordsOf } from '@/layouts/loadingKit'
import { GRID_SIZE_COPY } from '@/layouts/copy'
import { focusPicker } from '@/layouts/Picker.focus'
import { useAppPrefs } from '@/stores/appPrefs'
import { useScreenFocusScope } from '@/layouts/focus'
import { LINE_RATIO, linesHeightOf } from '@/layouts/textHeights'
import {
  CARD_LAYOUTS,
  CHEVRONS,
  type CardLayout,
  type GridKit,
  type GridProps,
  cardLayoutOf,
  headingLabelOf,
  isRowView,
} from '@/layouts/gridKit'
import {
  type CardRun,
  GRID_ROWS,
  type GridRow,
  type GridRowKind,
  type GridRowOf,
  gridColumnsOf,
} from '@/layouts/gridRows'
import { type JumpFocus, useJumpFocus } from '@/layouts/useJumpFocus'
import { useGrid } from '@/layouts/useGrid'
import { TV_GUTTER, TV_SIZES } from '@/theme/tvSizes'
import { themedStyles, useTheme } from '@/theme/useTheme'
import { APP_ICONS } from '@/theme/icons'
import {
  TITLE_ICON,
  GAP,
  LEAST_ROW_WIDTH,
  TILE_WIDTHS,
  GROWTH_ROOM,
  headerHeightOf,
  GRID_SIZE_OPTIONS,
  hasCaptionOf,
  captionHeightOf,
  cardWidthForRows,
  GRID_ROWS_AT_ONCE,
  panelFitOf,
} from '@/layouts/gridSizes.focus'

const SizePicker = focusPicker.Picker

// Screens of rows kept drawn: the one in view and one above and below it.
const GRID_WINDOW = 3

type RowCardProps = {
  card: ShelfCard
  hasPicture: boolean
  isPreferred: boolean
  jump: JumpFocus | null
  onPress: () => void
}

/**
 * A card of the list or tiles view, the remote's to move to: a row of words, ringed while
 * focused. It takes the focus back when the page it opened goes back, as a `FocusCard` does,
 * and select held down opens its menu of marks as on one.
 */
const RowCard = ({ card, hasPicture, isPreferred, jump, onPress }: RowCardProps) => {
  const pressable = useRef<ComponentRef<typeof Pressable>>(null)
  const styles = useStyles()
  const text = useTheme((theme) => theme.palette.text)
  useJumpFocus({ jump, view: pressable })
  const tvCard = useTvCard({ card, place: card.key, view: pressable, onPress })
  return (
    <Pressable
      ref={pressable}
      accessibilityLabel={cardLabelOf({ card })}
      accessibilityRole="button"
      hasTVPreferredFocus={isPreferred}
      onBlur={tvCard.onBlur}
      onFocus={tvCard.onFocus}
      onPress={tvCard.onPress}
      style={({ focused }) => [styles.rowCard, focused && styles.focused]}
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
        {card.line !== null && (
          <Text numberOfLines={1} style={styles.rowLine}>
            {card.line}
          </Text>
        )}
        <RowRatings card={card} sizes={TV_SIZES} />
      </View>
      {tvCard.menu}
    </Pressable>
  )
}

type JumpRowProps = {
  jump: JumpScale
  onJump: (keys: ReadonlySet<string>) => void
}

/**
 * The web's jump strip as a row the remote moves along, over the cards: each step takes the
 * focus to the first card under it; a step no card is under cannot be reached.
 */
const JumpRow = ({ jump, onJump }: JumpRowProps) => {
  const styles = useStyles()
  return (
    <ScrollView
      accessibilityLabel={JUMP_SCALE_LABELS[jump.field]}
      contentContainerStyle={styles.jumpRow}
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.jumpScroll}
    >
      {jump.unit !== null && <Text style={styles.unit}>{jump.unit}</Text>}
      {jump.marks.map((mark) => {
        const keys = jump.entries.get(mark.key)
        return (
          <Pressable
            key={mark.key}
            accessibilityLabel={mark.name}
            accessibilityRole="button"
            accessibilityState={{ disabled: keys === undefined }}
            disabled={keys === undefined}
            focusable={keys !== undefined}
            onPress={() => keys !== undefined && onJump(keys)}
            style={({ focused }) => [styles.mark, focused && styles.focused]}
          >
            <Text style={[styles.markLabel, keys === undefined && styles.markEmpty]}>
              {mark.label}
            </Text>
          </Pressable>
        )
      })}
    </ScrollView>
  )
}

/**
 * The key of what takes the focus as the grid opens: its first row's first card, or its first
 * bucket.
 */
const firstKeyOf = (rows: readonly GridRow[]): string | null => {
  const [first] = rows
  if (first === undefined) return null
  return first.kind === GRID_ROWS.header ? first.key : (first.cards[0]?.key ?? null)
}

// What a grid's rows draw from beyond the row itself.
type GridRowContext = {
  view: LibraryView
  preferred: string | null
  heightOf: (row: GridRow) => number
  widthOf: (run: CardRun) => number
  panel: PanelScale
  hasCaption: (shape: CardShape) => boolean
  jumpOf: (card: ShelfCard) => JumpFocus | null
  toggle: ReturnType<typeof useGrid>['toggle']
  settle: () => void
  onOpen: GridProps['onOpen']
}

type GridCellProps = { card: ShelfCard; width: number; grid: GridRowContext }

type RowCellProps = GridCellProps

// A card of the list or tiles view, in its column.
const RowCell = ({ card, width, grid }: RowCellProps) => (
  <View style={{ width }}>
    <RowCard
      card={card}
      hasPicture={grid.view === LIBRARY_VIEWS.tiles}
      isPreferred={card.key === grid.preferred}
      jump={grid.jumpOf(card)}
      onPress={() => grid.onOpen(card)}
    />
  </View>
)

type CardCellProps = GridCellProps

const CardCell = ({ card, width, grid }: CardCellProps) => (
  <FocusCard
    card={card}
    hasCaption={grid.hasCaption(card.shape)}
    isPreferred={card.key === grid.preferred}
    jump={grid.jumpOf(card)}
    onPress={() => grid.onOpen(card)}
    width={width}
  />
)

type PanelCellProps = GridCellProps

/**
 * A show as the web's wide show card, the remote's to move to, ringed while focused. It takes
 * the focus back when the page it opened goes back, and select held down opens its menu of
 * marks, as a `FocusCard` does.
 */
const PanelCell = ({ card, width, grid }: PanelCellProps) => {
  const pressable = useRef<ComponentRef<typeof Pressable>>(null)
  const styles = useStyles()
  useJumpFocus({ jump: grid.jumpOf(card), view: pressable })
  const tvCard = useTvCard({
    card,
    place: card.key,
    view: pressable,
    onPress: () => grid.onOpen(card),
  })
  return (
    <Pressable
      ref={pressable}
      accessibilityLabel={cardLabelOf({ card })}
      accessibilityRole="button"
      hasTVPreferredFocus={card.key === grid.preferred}
      onBlur={tvCard.onBlur}
      onFocus={tvCard.onFocus}
      onPress={tvCard.onPress}
      style={[
        styles.panel,
        { borderRadius: grid.panel.radius },
        tvCard.isFocused && styles.panelFocused,
      ]}
    >
      <PanelFace card={card} scale={grid.panel} width={width - 2 * TV_SIZES.tvFocusRing} />
      {tvCard.menu}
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

/**
 * A place whose page is not read yet: an empty card its width in a row its height, which the
 * remote cannot land on, so a jump's focus waits for the card that takes its place.
 */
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

type CardsRowProps = GridRowPartProps<typeof GRID_ROWS.cards>

// A run of cards across the grid.
const CardsRow = ({ row, grid }: CardsRowProps) => {
  const styles = useStyles()
  const layout = cardLayoutOf({ view: grid.view, hasPanels: row.hasPanels })
  return (
    <View
      style={[
        styles.cards,
        layout !== CARD_LAYOUTS.cards && styles.rowCards,
        { height: grid.heightOf(row) },
      ]}
    >
      {row.cards.map((cell) => (
        <KeyedView<SlotViewsProps>
          key={cell.key}
          view={slotViewOf({ cell, width: grid.widthOf(row), grid, layout })}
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

/**
 * A library on a TV: along the top Home and then the page's buttons, under them its name and what
 * it holds with the jump row beside them, and below them the cards in rows the remote moves
 * through, small enough for three rows to show, never the touch layout made larger. A library's
 * own search box is the touch layout's alone; a TV searches from Home. Focus starts on the first
 * card, and each jump moves it to the card jumped to.
 */
const Grid = ({
  title,
  icon,
  line,
  notice,
  toolbar,
  sections,
  view,
  jump,
  onOpen,
  hasPosterCaptions = false,
  onCardsReached,
  onCardsShown,
}: GridProps) => {
  const screen = useWindowDimensions()
  const styles = useStyles()
  const text = useTheme((theme) => theme.palette.text)
  const isRows = isRowView(view)
  const noticeWords = noticeWordsOf(notice)
  const loading = loadingLabelOf(notice)
  const size = useAppPrefs((prefs) => prefs.gridSize)
  const changePrefs = useAppPrefs((prefs) => prefs.change)
  const [listHeight, setListHeight] = useState(0)
  const captionHeight = focusCaptionHeightOf(screen.fontScale)
  const hasCaption = (shape: CardShape): boolean => hasPosterCaptions || hasCaptionOf(shape)
  const captionOf = (shape: CardShape): number =>
    hasPosterCaptions ? captionHeight : captionHeightOf({ shape, captionHeight })
  const panel = panelFitOf(size)
  const { columnsOf, widthOf } = gridColumnsOf({
    room: screen.width - 2 * TV_GUTTER,
    gap: GAP,
    leastOf: ({ shape, hasPanels }) => {
      if (hasPanels) return panel.least
      return isRows
        ? LEAST_ROW_WIDTH
        : cardWidthForRows({ shape, listHeight, captionHeight: captionOf(shape), size })
    },
  })
  const wordsHeight = linesHeightOf({
    sizes: [TV_SIZES.textLg, TV_SIZES.text],
    fontScale: screen.fontScale,
  })
  const heightOf = (row: GridRow): number => {
    if (row.kind === GRID_ROWS.header) return headerHeightOf(screen.fontScale)
    if (row.hasPanels) {
      return (
        panelHeightOf({ scale: panel.scale, fontScale: screen.fontScale }) +
        2 * TV_SIZES.tvFocusRing +
        2 * TV_SIZES.space1 +
        TV_SIZES.space2
      )
    }
    if (isRows) {
      const picture = pictureHeightOf({ shape: row.shape, width: TILE_WIDTHS[row.shape] })
      const words =
        wordsHeight +
        rowRatingsHeightOf({
          cards: row.cards.filter(isReadCell),
          sizes: TV_SIZES,
          fontScale: screen.fontScale,
        })
      return (
        Math.max(view === LIBRARY_VIEWS.tiles ? picture : 0, words) +
        TV_SIZES.space3 * 2 +
        TV_SIZES.space2
      )
    }
    return (
      pictureHeightOf({ shape: row.shape, width: widthOf(row) }) +
      captionOf(row.shape) +
      2 * GROWTH_ROOM
    )
  }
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
  /**
   * Each jump counts, the same card twice included. The count last handled is kept apart from
   * rendering, so the card jumped to asks for the focus once for its jump and never again as it
   * mounts afresh: scrolled back to, its bucket reopened, the grid sorted again.
   */
  const [jumped, setJumped] = useState<{ card: string; count: number } | null>(null)
  const handledJump = useRef(0)
  const claimJump = (count: number): boolean => {
    if (count <= handledJump.current) return false
    handledJump.current = count
    return true
  }
  const jumpOf = (card: ShelfCard): JumpFocus | null =>
    jumped !== null && card.key === jumped.card ? { count: jumped.count, claim: claimJump } : null
  /**
   * The first card, or bucket, takes the focus as the grid opens, and only then: once anything
   * on the screen has had it, a card drawn later (after a sort, or once a search finds some)
   * must not pull it from the viewer. The header hears its controls' focus as it bubbles up.
   */
  const { isOpening, settle } = useScreenFocusScope()
  const preferred = isOpening ? firstKeyOf(rows) : null
  // What the rows draw from beyond `rows` itself, the one value while neither changes.
  const drawn = useMemo(() => ({ jumped, preferred }), [jumped, preferred])

  type RenderRowProps = { item: GridRow }

  const grid: GridRowContext = {
    view,
    preferred,
    heightOf,
    widthOf,
    panel: panel.scale,
    hasCaption,
    jumpOf,
    toggle,
    settle,
    onOpen,
  }

  const renderRow = ({ item: row }: RenderRowProps) => (
    <KeyedView<GridRowViewsProps>
      view={gridRowViewOf({ grid, kind: row.kind, row })}
      views={GRID_ROW_VIEWS}
    />
  )

  return (
    <View style={styles.ground}>
      <View style={styles.top}>
        {/* Outside the header, whose controls spend the opening focus: the first card keeps it. */}
        <HomePlate />
        {(toolbar !== null || !isRows) && (
          <View onFocus={settle} style={styles.toolbarSlot}>
            <FocusBand>
              <View style={styles.toolbar}>
                {toolbar}
                {!isRows && (
                  <SizePicker
                    icon={APP_ICONS.grid}
                    label={GRID_SIZE_COPY.label}
                    onChoose={(gridSize) => changePrefs({ gridSize })}
                    options={GRID_SIZE_OPTIONS}
                    value={size}
                  />
                )}
              </View>
            </FocusBand>
          </View>
        )}
      </View>
      <View onFocus={settle} style={styles.header}>
        <View style={styles.titleRow}>
          {icon !== null && <Icon colour={text} name={icon} size={TITLE_ICON} />}
          <Text variant={TEXT_VARIANTS.display} accessibilityRole="header" style={styles.title}>
            {title}
          </Text>
          {line !== null && <Text style={styles.line}>{line}</Text>}
          {jump !== null && (
            <JumpRow
              jump={jump}
              onJump={(keys) => {
                const card = jumpTo(keys)
                if (card === null) return
                settle()
                // From the latest count, so two presses before a render make two jumps.
                setJumped((was) => ({ card, count: (was?.count ?? 0) + 1 }))
              }}
            />
          )}
        </View>
        {noticeWords !== null && <Text style={styles.notice}>{noticeWords}</Text>}
      </View>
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
            contentContainerStyle={styles.content}
            data={rows}
            extraData={drawn}
            getItemLayout={getItemLayout}
            keyExtractor={(row) => row.key}
            initialNumToRender={GRID_ROWS_AT_ONCE}
            maxToRenderPerBatch={GRID_ROWS_AT_ONCE}
            onViewableItemsChanged={onViewableItemsChanged}
            renderItem={renderRow}
            style={{ height: listHeight }}
            windowSize={GRID_WINDOW}
          />
        )}
      </View>
      {loading !== null && <FocusLoadingLayer label={loading} />}
    </View>
  )
}

// A library on a TV.
export const focusGrid: GridKit = { Grid, canDrawPages: false }

const useStyles = themedStyles((colours) =>
  StyleSheet.create({
    ground: { flex: 1, backgroundColor: colours.ground },
    top: {
      flexShrink: 0,
      flexDirection: 'row',
      alignItems: 'center',
      gap: TV_SIZES.space3,
      paddingTop: TV_SIZES.space6,
      paddingHorizontal: TV_GUTTER,
    },
    toolbarSlot: { flex: 1 },
    header: {
      flexShrink: 0,
      gap: TV_SIZES.space2,
      paddingTop: TV_SIZES.space2,
      paddingHorizontal: TV_GUTTER,
      paddingBottom: TV_SIZES.space2,
    },
    titleRow: { flexDirection: 'row', alignItems: 'center', gap: TV_SIZES.space3 },
    title: { color: colours.text, fontSize: TV_SIZES.textXl, fontWeight: 'bold' },
    line: { color: colours.muted, fontSize: TV_SIZES.textLg },
    toolbar: { flexDirection: 'row', alignItems: 'center', gap: TV_SIZES.space3 },
    notice: { color: colours.muted, fontSize: TV_SIZES.textLg },
    /**
     * A horizontal ScrollView grows by default, which would leave the cards below no room.
     * Beside the name and the line, taking the rest of the row and scrolling within it.
     */
    jumpScroll: { flexGrow: 1, flexShrink: 1 },
    jumpRow: { gap: TV_SIZES.space0, paddingVertical: TV_SIZES.space1, alignItems: 'center' },
    unit: { color: colours.muted, fontSize: TV_SIZES.text, paddingRight: TV_SIZES.space1 },
    mark: {
      minWidth: TV_SIZES.controlLarge,
      minHeight: TV_SIZES.controlLarge,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: TV_SIZES.radius,
      borderWidth: TV_SIZES.tvFocusRing,
      borderColor: 'transparent',
    },
    markLabel: { color: colours.muted, fontSize: TV_SIZES.textLg, fontWeight: '600' },
    markEmpty: { color: colours.line },
    focused: { borderColor: colours.text, backgroundColor: colours.quiet },
    listSlot: { flex: 1 },
    content: { paddingHorizontal: TV_GUTTER, paddingBottom: TV_SIZES.space6 },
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
    cards: { flexDirection: 'row', gap: GAP, paddingVertical: GROWTH_ROOM },
    rowCards: { paddingVertical: TV_SIZES.space1 },
    panel: { borderWidth: TV_SIZES.tvFocusRing, borderColor: 'transparent' },
    panelFocused: { borderColor: colours.text },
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
      fontWeight: '600',
    },
    rowLine: {
      color: colours.muted,
      fontSize: TV_SIZES.text,
      lineHeight: TV_SIZES.text * LINE_RATIO,
    },
  }),
)
