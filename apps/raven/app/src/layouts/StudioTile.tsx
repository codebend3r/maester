import { type StudioLogoBox } from '@raven/core'
import { StyleSheet, View } from 'react-native'

import { StudioLogo } from '@/layouts/StudioLogo'
import { Text } from '@/layouts/Text'
import { LINE_RATIO, linesHeightOf } from '@/layouts/textHeights'
import type { ShelfCard } from '@/queries/cards'
import { studioTintOf } from '@/theme/studioGround'
import { pictureStyles } from '@/theme/useTheme'

// How a studio's tile is sized: how tall it stands at the least, the room inside it, and its logo's.
export type StudioTileScale = {
  height: number
  padding: number
  gap: number
  radius: number
  logo: StudioLogoBox
  // The type its count is set in.
  count: number
}

type StudioTileHeightOfProps = { scale: StudioTileScale; fontScale: number }

// How tall a tile stands: its own height, or more where the viewer's text size needs it.
export const studioTileHeightOf = ({ scale, fontScale }: StudioTileHeightOfProps): number => {
  const count = linesHeightOf({ sizes: [scale.count], fontScale })
  return Math.max(scale.height, scale.logo.height + scale.gap + count + 2 * scale.padding)
}

type StudioTileProps = {
  card: ShelfCard
  scale: StudioTileScale
  width: number
  height: number
}

type StudioTileLabelOfProps = Pick<ShelfCard, 'title' | 'line'>

// What a tile is called aloud: the studio, and what it holds.
export const studioTileLabelOf = ({ title, line }: StudioTileLabelOfProps): string =>
  [title, line].filter(Boolean).join(', ')

// A studio's logo on its own colour, over what it holds.
export const StudioTile = ({ card, scale, width, height }: StudioTileProps) => {
  const styles = useStyles()
  const { studio } = card
  return (
    studio !== undefined && (
      <View
        style={[
          styles.tile,
          {
            width,
            height,
            gap: scale.gap,
            padding: scale.padding,
            borderRadius: scale.radius,
            backgroundColor: studioTintOf(studio.tint),
          },
        ]}
      >
        <StudioLogo
          box={{
            width: Math.min(scale.logo.width, width - 2 * scale.padding),
            height: scale.logo.height,
          }}
          studio={studio}
        />
        <Text
          numberOfLines={1}
          style={[styles.count, { fontSize: scale.count, lineHeight: scale.count * LINE_RATIO }]}
        >
          {card.line}
        </Text>
      </View>
    )
  )
}

const useStyles = pictureStyles((colours) =>
  StyleSheet.create({
    tile: { alignItems: 'center', justifyContent: 'center' },
    count: { color: colours.muted },
  }),
)
