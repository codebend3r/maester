import { LIBRARY_VIEWS, type LibraryView } from '@raven/core'
import { type ComponentRef, type ComponentType, useMemo, useRef, useState } from 'react'
import { FlatList, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native'

import { Icon } from '@raven/native'
import { useTvCard } from '@/cardMenu/useTvCard'
import { Text, TEXT_VARIANTS } from '@/layouts/Text'
import { type CardShape, type ShelfCard, cardLabelOf } from '@/queries/cards'
import {
  type GridCellProps as ScaffoldCellProps,
  type GridRowPartProps as ScaffoldRowProps,
  gridScaffoldFor,
} from '@/layouts/gridScaffold'
import { CardPicture } from '@/layouts/Card'
import { FocusCard, TV_WATCHED_BADGE } from '@/layouts/FocusCard'
import { useCardsReached, useRowSpan } from '@/layouts/cardsReached'
import { FocusBand } from '@/layouts/FocusBand'
import { PanelFace, type PanelScale } from '@/layouts/PanelCard'
import { studioTileLabelOf, StudioTile } from '@/layouts/StudioTile'
import { RowRatings } from '@/layouts/RatingPanel'
import { HomePlateAlone } from '@/layouts/HomePlate.focus'
import { FocusLoadingLayer } from '@/layouts/Loading.focus'
import { loadingLabelOf, noticeWordsOf } from '@/layouts/loadingKit'
import { GRID_SIZE_COPY } from '@/layouts/copy'
import { ghostRowOf } from '@/layouts/GridMore'
import { FocusGridMore } from '@/layouts/GridMore.focus'
import { JumpRow } from '@/layouts/JumpRow.focus'
import { FocusCardsFrame, SectionHeading } from '@/layouts/GridShelf.focus'
import { focusPicker } from '@/layouts/Picker.focus'
import { useAppPrefs } from '@/stores/appPrefs'
import { useScreenFocusScope } from '@/layouts/focus'
import { StreamingPlate } from '@/layouts/StreamingPill.focus'
import { requestTVFocus } from '@/layouts/tvFocus'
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
import { TV_GUTTER, TV_SIZES } from '@/theme/tvSizes'
import { themedStyles, useTheme } from '@/theme/useTheme'
import { APP_ICONS } from '@/theme/icons'
import {
  GRID_ROWS_AT_ONCE,
  GRID_SIZE_OPTIONS,
  STUDIO_SCALE,
  TILE_WIDTHS,
  TITLE_ICON,
  focusGridMetricsOf,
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

/**
 * The key of what takes the focus as the grid opens: its first row's first card, or its first
 * section's heading.
 */
const firstKeyOf = (rows: readonly GridRow[]): string | null => {
  const [first] = rows
  if (first === undefined) return null
  return first.kind === GRID_ROWS.cards ? (first.cards[0]?.key ?? null) : first.key
}

// What a grid's rows draw from beyond the row itself.
type GridRowContext = {
  view: LibraryView
  preferred: string | null
  gap: number
  heightOf: (row: GridRow) => number
  widthOf: (run: CardRun) => number
  panel: PanelScale
  // How tall a studio's tile stands at the viewer's text size.
  studioHeight: number
  hasCaption: (shape: CardShape) => boolean
  jumpOf: (card: ShelfCard) => JumpFocus | null
  toggle: ReturnType<typeof useGrid>['toggle']
  settle: () => void
  onOpen: GridProps['onOpen']
}

type GridCellProps = ScaffoldCellProps<GridRowContext>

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
        tvCard.isFocused && styles.faceFocused,
      ]}
    >
      <PanelFace card={card} scale={grid.panel} width={width - 2 * TV_SIZES.tvFocusRing} />
      {tvCard.menu}
    </Pressable>
  )
}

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

const GRID_CELLS = {
  [CARD_LAYOUTS.rows]: RowCell,
  [CARD_LAYOUTS.cards]: CardCell,
  [CARD_LAYOUTS.panels]: PanelCell,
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
 * A library on a TV: along the top Home and then the page's buttons, under them its name and what
 * it holds with the jump row beside them, and below them the cards in rows the remote moves
 * through, small enough for three rows to show, never the touch layout made larger. A section with
 * a page of its own is one row under a heading that opens it. A library's own search box is the
 * touch layout's alone, since a TV searches from Home, but for a page with a `finder`, in a band of
 * its own under the name. Focus starts on the first card or heading, and each jump moves it to the
 * card jumped to.
 */
const Grid = ({
  title,
  icon,
  line,
  notice,
  toolbar,
  finder = null,
  sections,
  view,
  jump,
  onOpen,
  hasPosterCaptions = false,
  hasSizes = !isRowView(view),
  more = null,
  onCardsReached,
  onCardsShown,
}: GridProps) => {
  const screen = useWindowDimensions()
  const styles = useStyles()
  const text = useTheme((theme) => theme.palette.text)
  const noticeWords = noticeWordsOf(notice)
  const loading = loadingLabelOf(notice)
  const size = useAppPrefs((prefs) => prefs.gridSize)
  const changePrefs = useAppPrefs((prefs) => prefs.change)
  const [listHeight, setListHeight] = useState(0)
  const { gap, panel, studioHeight, hasCaption, columnsOf, widthOf, heightOf } = focusGridMetricsOf(
    { size, view, hasPosterCaptions, listHeight, screen },
  )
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
  const home = useRef<ComponentRef<typeof Pressable>>(null)
  const preferred = isOpening ? firstKeyOf(rows) : null
  // What the rows draw from beyond `rows` itself, the one value while neither changes.
  const drawn = useMemo(() => ({ jumped, preferred }), [jumped, preferred])

  // Moves the remote to the card a jump lands on, from the latest count, so two presses before a render make two jumps.
  const landOn = (keys: ReadonlySet<string>) => {
    const card = jumpTo(keys)
    if (card === null) return
    settle()
    setJumped((was) => ({ card, count: (was?.count ?? 0) + 1 }))
  }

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

  type RenderRowProps = { item: GridRow }

  const grid: GridRowContext = {
    view,
    preferred,
    gap,
    heightOf,
    widthOf,
    panel,
    studioHeight,
    hasCaption,
    jumpOf,
    toggle,
    settle,
    onOpen,
  }

  const renderRow = ({ item: row }: RenderRowProps) => <GridRowView grid={grid} row={row} />

  return (
    <View style={styles.ground}>
      <View style={styles.top}>
        {/* Outside the header, whose controls spend the opening focus: the first card keeps it. */}
        <HomePlateAlone view={home} />
        {(toolbar !== null || hasSizes) && (
          <View onFocus={settle} style={styles.toolbarSlot}>
            <FocusBand>
              <View style={styles.toolbar}>
                {toolbar}
                {hasSizes && (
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
        <StreamingPlate onGone={() => requestTVFocus(home.current)} row={styles.pill} />
      </View>
      <View onFocus={settle} style={styles.header}>
        <View style={styles.titleRow}>
          {icon !== null && <Icon colour={text} name={icon} size={TITLE_ICON} />}
          <Text variant={TEXT_VARIANTS.display} accessibilityRole="header" style={styles.title}>
            {title}
          </Text>
          {line !== null && (
            <Text style={[styles.line, jump === null && styles.wholeLine]}>{line}</Text>
          )}
          {jump !== null && <JumpRow jump={jump} onJump={landOn} />}
        </View>
        {finder !== null && (
          <FocusBand>
            <View style={styles.toolbar}>{finder}</View>
          </FocusBand>
        )}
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
      // The streaming pill keeps the right end, whether or not a toolbar takes the room between.
      justifyContent: 'space-between',
      gap: TV_SIZES.space3,
      paddingTop: TV_SIZES.space6,
      paddingHorizontal: TV_GUTTER,
    },
    toolbarSlot: { flex: 1 },
    pill: { flexShrink: 0 },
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
    // Beside the name with no jump strip to share the row, a long line wraps rather than runs off the screen.
    wholeLine: { flexShrink: 1 },
    // Wraps where the streaming pill beside it leaves a long toolbar too little room.
    toolbar: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: TV_SIZES.space3 },
    notice: { color: colours.muted, fontSize: TV_SIZES.textLg },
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
    panel: { borderWidth: TV_SIZES.tvFocusRing, borderColor: 'transparent' },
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
    rowLine: {
      color: colours.muted,
      fontSize: TV_SIZES.text,
      lineHeight: TV_SIZES.text * LINE_RATIO,
    },
  }),
)
