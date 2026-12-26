import { KeyedView, type ViewOf, type ViewsOf } from '@raven/ui/headless'
import type { ComponentType } from 'react'
import { ActivityIndicator, StyleSheet, View } from 'react-native'

import { pictureHeightOf } from '@/layouts/Card'
import { GRID_MORES, type GridMore as More } from '@/layouts/gridKit'
import type { CardRun } from '@/layouts/gridRows'
import { Text } from '@/layouts/Text'
import { CARD_SHAPES } from '@/queries/cards'
import { CARD_FACES } from '@/queries/libraryGrid'
import type { Sizes } from '@/theme/appTheme'
import { themedStyles, useTheme } from '@/theme/useTheme'

export type TryAgainProps = { onRetry: () => void }

type GridMoreForProps = {
  sizes: Sizes
  // The platform's button that asks for a failed page once more.
  TryAgain: ComponentType<TryAgainProps>
}

// The row of posters on their way, as wide and as tall as the grid draws them.
type GhostRow = { columns: number; gap: number; width: number; height: number }

type GhostRowOfProps = {
  columnsOf: (run: CardRun) => number
  widthOf: (run: CardRun) => number
  gap: number
}

const POSTERS: CardRun = { shape: CARD_SHAPES.poster, faces: CARD_FACES.cards, isShelf: false }

// The posters on their way, laid out by the grid's own measures.
export const ghostRowOf = ({ columnsOf, widthOf, gap }: GhostRowOfProps): GhostRow => {
  const width = widthOf(POSTERS)
  return {
    columns: columnsOf(POSTERS),
    gap,
    width,
    height: pictureHeightOf({ shape: POSTERS.shape, width }),
  }
}

type GridMoreProps = { more: More; ghosts: GhostRow }

type MoreViewsProps = {
  [GRID_MORES.loading]: { label: string; ghosts: GhostRow }
  [GRID_MORES.failed]: { message: string } & TryAgainProps
}

const moreViewOf = ({ more, ghosts }: GridMoreProps): ViewOf<MoreViewsProps> =>
  more.kind === GRID_MORES.loading
    ? { key: GRID_MORES.loading, props: { label: more.label, ghosts } }
    : { key: GRID_MORES.failed, props: { message: more.message, onRetry: more.onRetry } }

/**
 * The foot of a grid read a page at a time, at a platform's scale: while the next page is on its
 * way, a row of empty posters where its cards will be under a spinner and what is loading, none
 * of it the remote's to land on; once it failed, why, and a button that asks again.
 */
export const gridMoreFor = ({
  sizes,
  TryAgain,
}: GridMoreForProps): ComponentType<GridMoreProps> => {
  const LoadingMore = ({ label, ghosts }: MoreViewsProps[typeof GRID_MORES.loading]) => {
    const styles = useStyles()
    const text = useTheme((theme) => theme.palette.text)
    return (
      <View
        accessibilityLabel={label}
        accessibilityLiveRegion="polite"
        accessibilityRole="progressbar"
        accessible
        style={[styles.loading, { gap: ghosts.gap }]}
      >
        {Array.from({ length: ghosts.columns }, (_, at) => (
          <View key={at} style={[styles.ghost, { width: ghosts.width, height: ghosts.height }]} />
        ))}
        <View style={styles.pillSlot}>
          <View style={styles.pill}>
            <ActivityIndicator color={text} size="small" />
            <Text style={styles.words}>{label}</Text>
          </View>
        </View>
      </View>
    )
  }

  const MoreFailed = ({ message, onRetry }: MoreViewsProps[typeof GRID_MORES.failed]) => {
    const styles = useStyles()
    return (
      <View style={styles.failed}>
        <Text accessibilityLiveRegion="polite" style={styles.reason}>
          {message}
        </Text>
        <TryAgain onRetry={onRetry} />
      </View>
    )
  }

  const MORE_VIEWS = {
    [GRID_MORES.loading]: LoadingMore,
    [GRID_MORES.failed]: MoreFailed,
  } as const satisfies ViewsOf<MoreViewsProps>

  const useStyles = themedStyles((colours) =>
    StyleSheet.create({
      loading: { flexDirection: 'row', paddingVertical: sizes.space4 },
      ghost: {
        borderRadius: sizes.radius,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: colours.line,
        backgroundColor: colours.raised,
      },
      pillSlot: {
        position: 'absolute',
        top: sizes.space8,
        left: 0,
        right: 0,
        alignItems: 'center',
      },
      pill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: sizes.space2,
        paddingVertical: sizes.space2,
        paddingHorizontal: sizes.space4,
        borderRadius: sizes.radiusPill,
        backgroundColor: colours.quiet,
      },
      words: { color: colours.text, fontSize: sizes.text },
      failed: { alignItems: 'flex-start', gap: sizes.space3, paddingVertical: sizes.space4 },
      reason: { color: colours.muted, fontSize: sizes.text },
    }),
  )

  return (props: GridMoreProps) => (
    <KeyedView<MoreViewsProps> view={moreViewOf(props)} views={MORE_VIEWS} />
  )
}
