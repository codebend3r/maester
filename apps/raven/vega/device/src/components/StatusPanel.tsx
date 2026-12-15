import { type ItemDetails, USER_RATING_RANGE } from '@raven/core'
import { MARK_TONES, type MarkTone } from '@raven/ui/itemStatus'
import { type ComponentType, type ReactNode, type RefObject, createElement } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'

import { PANEL_STYLES } from '@/components/panelStyles'
import { Ring } from '@/components/Ring'
import { VEGA_COPY } from '@/copy'
import {
  FAVOURITE_TARGETS,
  STATUS_CELL_KINDS,
  type StatusCellKind,
  type StatusCells,
  statusCellsOf,
} from '@/item/statusCells'
import {
  useBinge,
  useSetBinge,
  useSetItemFavourite,
  useSetMediaFavourite,
  useSetWatched,
} from '@/queries/queries'
import { COLOURS, FONT_SIZES, PANEL, RADII, RINGS, SPACE } from '@/theme/tokens'

const { marks: MARKS } = VEGA_COPY

// A mark's ink at rest: on in the bright accent, partly in the main ink, off in the quiet one.
const TONE_INKS = {
  [MARK_TONES.on]: COLOURS.leafBright,
  [MARK_TONES.partial]: COLOURS.bark,
  [MARK_TONES.off]: COLOURS.lichenFaint,
} as const satisfies Record<MarkTone, string>

// A mark's ink on the light fill of the cell in focus, where only a mark that is on keeps its red.
const FOCUSED_TONE_INKS = {
  [MARK_TONES.on]: COLOURS.leaf,
  [MARK_TONES.partial]: COLOURS.night,
  [MARK_TONES.off]: COLOURS.night,
} as const satisfies Record<MarkTone, string>

type InkOfProps = { tone: MarkTone; isFocused: boolean }

const inkOf = ({ tone, isFocused }: InkOfProps): string =>
  isFocused ? FOCUSED_TONE_INKS[tone] : TONE_INKS[tone]

type CellFrameProps = {
  caption: string
  said: string
  isFirst: boolean
  onPress: () => void
  // The cell itself, which the page hands the focus back to as the rating sheet closes.
  frame?: RefObject<View | null>
  // The value over the caption, drawn for a cell at rest or in focus.
  children: (isFocused: boolean) => ReactNode
}

/**
 * One cell the remote lands on: its value centred over its caption, on the light fill with dark
 * ink while it has the focus. It says where the mark stands and what Select does.
 */
const CellFrame = ({ caption, said, isFirst, onPress, frame, children }: CellFrameProps) => (
  <Pressable
    ref={frame}
    onPress={onPress}
    accessibilityRole="button"
    accessibilityLabel={said}
    style={({ focused }) => [styles.cell, !isFirst && styles.divided, focused && styles.focused]}
  >
    {({ focused }) => (
      <>
        <View style={styles.value}>{children(focused)}</View>
        <Text style={[PANEL_STYLES.caption, styles.caption, focused && styles.focusedInk]}>
          {caption}
        </Text>
      </>
    )}
  </Pressable>
)

type StatusCellViewProps<K extends StatusCellKind> = {
  cell: StatusCells[K]
  itemId: number
  isFirst: boolean
  // Opens the rating sheet.
  onRate: () => void
  ratingCell: RefObject<View | null>
}

// A whole percentage's scale.
const PERCENT = 100

const RATING_SPAN = USER_RATING_RANGE.max - USER_RATING_RANGE.min

type RatingTrackOfProps = { isFocused: boolean; isRated: boolean }

// The ring under the arc: faint under a rating, and the whole outline of the circle with none.
const ratingTrackOf = ({ isFocused, isRated }: RatingTrackOfProps): string => {
  if (isFocused) return COLOURS.lichen
  return isRated ? COLOURS.track : COLOURS.lichenFaint
}

// Your rating: a ring drawn round to the viewer's mark with the number inside, or an empty one reading Rate.
const RatingCell = ({
  cell,
  isFirst,
  onRate,
  ratingCell,
}: StatusCellViewProps<typeof STATUS_CELL_KINDS.rating>) => (
  <CellFrame
    caption={cell.caption}
    said={cell.said}
    isFirst={isFirst}
    onPress={onRate}
    frame={ratingCell}
  >
    {(isFocused) => (
      <Ring
        {...RINGS.rating}
        fraction={((cell.rating ?? USER_RATING_RANGE.min) - USER_RATING_RANGE.min) / RATING_SPAN}
        colour={isFocused ? COLOURS.leaf : COLOURS.leafBright}
        track={ratingTrackOf({ isFocused, isRated: cell.rating !== null })}
      >
        <Text
          style={[
            styles.inRing,
            cell.rating === null && styles.rate,
            isFocused && styles.focusedInk,
          ]}
        >
          {cell.rating ?? MARKS.rate}
        </Text>
      </Ring>
    )}
  </CellFrame>
)

// Watched: a check and how much is watched, or a small ring and the percentage for a video part way through.
const WatchedCell = ({ cell, isFirst }: StatusCellViewProps<typeof STATUS_CELL_KINDS.watched>) => {
  const save = useSetWatched()
  return (
    <CellFrame
      caption={cell.caption}
      said={cell.said}
      isFirst={isFirst}
      onPress={() => save.mutate({ watched: cell.shouldMark, target: cell.target })}
    >
      {(isFocused) => {
        const ink = inkOf({ tone: cell.tone, isFocused })
        return (
          <>
            {cell.percent === null && (
              <Text style={[styles.word, { color: ink }]}>{MARKS.tick}</Text>
            )}
            {cell.percent !== null && (
              <Ring
                {...RINGS.progress}
                fraction={cell.percent / PERCENT}
                colour={ink}
                track={isFocused ? COLOURS.lichen : COLOURS.track}
              />
            )}
            <Text style={[styles.word, { color: ink }]}>{cell.word}</Text>
          </>
        )
      }}
    </CellFrame>
  )
}

type PopcornProps = { ink: string }

// Binge's mark, a tub of popcorn, drawn from views as this app carries no icons.
const Popcorn = ({ ink }: PopcornProps) => (
  <View style={styles.popcorn}>
    <View style={styles.kernels}>
      <View style={[styles.kernel, { backgroundColor: ink }]} />
      <View style={[styles.kernel, { backgroundColor: ink }]} />
      <View style={[styles.kernel, { backgroundColor: ink }]} />
    </View>
    <View style={[styles.tub, { borderColor: ink }]} />
  </View>
)

// Binging: whether the show sits first on the viewer's home page, which Select turns on or off.
const BingingCell = ({
  cell,
  itemId,
  isFirst,
}: StatusCellViewProps<typeof STATUS_CELL_KINDS.binging>) => {
  const save = useSetBinge(itemId)
  const { shouldSet } = cell
  return (
    <CellFrame
      caption={cell.caption}
      said={cell.said}
      isFirst={isFirst}
      onPress={() => (shouldSet === null ? undefined : save.mutate(shouldSet))}
    >
      {(isFocused) => {
        const ink = inkOf({ tone: cell.tone, isFocused })
        return (
          <>
            <Popcorn ink={ink} />
            <Text style={[styles.word, { color: ink }]}>{cell.word}</Text>
          </>
        )
      }}
    </CellFrame>
  )
}

type FavouriteCellProps = StatusCellViewProps<typeof STATUS_CELL_KINDS.favourite>

type FavouriteFaceProps = FavouriteCellProps & { onSet: (favourite: boolean) => void }

// Favourite's cell: a heart and no word, red while the title is one.
const FavouriteFace = ({ cell, isFirst, onSet }: FavouriteFaceProps) => (
  <CellFrame
    caption={cell.caption}
    said={cell.said}
    isFirst={isFirst}
    onPress={() => onSet(cell.shouldSet)}
  >
    {(isFocused) => (
      <Text style={[styles.heart, { color: inkOf({ tone: cell.tone, isFocused }) }]}>
        {MARKS.heart}
      </Text>
    )}
  </CellFrame>
)

// A show's or a season's own favourite.
const ItemFavouriteCell = (props: FavouriteCellProps) => {
  const save = useSetItemFavourite(props.cell.target.id)
  return <FavouriteFace {...props} onSet={save.mutate} />
}

// A film's or an episode's favourite, which its file keeps.
const MediaFavouriteCell = (props: FavouriteCellProps) => {
  const save = useSetMediaFavourite(props.cell.target.id)
  return <FavouriteFace {...props} onSet={save.mutate} />
}

const FAVOURITE_CELLS = {
  [FAVOURITE_TARGETS.item]: ItemFavouriteCell,
  [FAVOURITE_TARGETS.media]: MediaFavouriteCell,
} as const satisfies Record<keyof typeof FAVOURITE_TARGETS, ComponentType<FavouriteCellProps>>

const FavouriteCell = (props: FavouriteCellProps) => {
  const Cell = FAVOURITE_CELLS[props.cell.target.kind]
  return <Cell {...props} />
}

type StatusCellViews = { [K in StatusCellKind]: ComponentType<StatusCellViewProps<K>> }

const STATUS_CELL_VIEWS = {
  [STATUS_CELL_KINDS.rating]: RatingCell,
  [STATUS_CELL_KINDS.watched]: WatchedCell,
  [STATUS_CELL_KINDS.binging]: BingingCell,
  [STATUS_CELL_KINDS.favourite]: FavouriteCell,
} as const satisfies StatusCellViews

type StatusCellOfProps<K extends StatusCellKind> = { kind: K; props: StatusCellViewProps<K> }

const StatusCellOf = <K extends StatusCellKind>({ kind, props }: StatusCellOfProps<K>) => {
  // createElement keeps the map's entry and its props tied to the one `kind`, which JSX loses.
  const views: StatusCellViews = STATUS_CELL_VIEWS
  return createElement(views[kind], props)
}

type StatusPanelProps = {
  item: ItemDetails
  // Opens the rating sheet.
  onRate: () => void
  // Your rating's cell, which takes the focus back as the sheet closes.
  ratingCell: RefObject<View | null>
}

/**
 * The viewer's own marks for a title in one framed panel: Your rating, Watched, Binging for a
 * show, and Favourite. The remote lands on each; Select opens the rating sheet or flips the mark.
 */
export const StatusPanel = ({ item, onRate, ratingCell }: StatusPanelProps) => {
  const binge = useBinge()
  return (
    <View style={PANEL_STYLES.frame} accessibilityLabel={MARKS.yours}>
      {statusCellsOf({ item, binge: binge.data }).map((cell, index) => (
        <StatusCellOf
          key={cell.kind}
          kind={cell.kind}
          props={{ cell, itemId: item.id, isFirst: index === 0, onRate, ratingCell }}
        />
      ))}
    </View>
  )
}

const styles = StyleSheet.create({
  cell: {
    height: PANEL.height,
    minWidth: PANEL.cellWidth,
    paddingHorizontal: SPACE.medium,
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACE.medium,
    borderLeftWidth: PANEL.frame,
    borderLeftColor: 'transparent',
  },
  divided: { borderLeftColor: COLOURS.line },
  focused: {
    borderRadius: RADII.panel,
    borderLeftColor: 'transparent',
    backgroundColor: COLOURS.bark,
  },
  focusedInk: { color: COLOURS.night },
  value: {
    height: RINGS.rating.size,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACE.small,
  },
  caption: { textAlign: 'center' },
  inRing: { color: COLOURS.bark, fontSize: FONT_SIZES.small, fontWeight: 'bold' },
  rate: { color: COLOURS.lichen },
  word: { fontSize: FONT_SIZES.body, fontWeight: 'bold' },
  heart: { fontSize: FONT_SIZES.title },
  popcorn: { alignItems: 'center', gap: 1 },
  kernels: { flexDirection: 'row', gap: 1 },
  kernel: { width: 6, height: 6, borderRadius: RADII.pill },
  tub: {
    width: 18,
    height: 14,
    borderWidth: 2,
    borderBottomLeftRadius: 5,
    borderBottomRightRadius: 5,
  },
})
