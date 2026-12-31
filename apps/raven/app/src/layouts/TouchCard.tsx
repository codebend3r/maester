import { type ComponentType, useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'

import { useTouchCard } from '@/cardMenu/useTouchCard'
import { Text, TEXT_VARIANTS } from '@/layouts/Text'
import { type ShelfCard, cardLabelOf } from '@/queries/cards'
import { CardPicture } from '@/layouts/Card'
import { scoreOnlyOf } from '@/queries/sortBadge'
import { ResumeCard } from '@/layouts/ResumeCard'
import { touchCaptionScaleOf } from '@/layouts/captionScales'
import { UpcomingCaption, upcomingRowHeightOf } from '@/layouts/UpcomingCaption'
import { type GridCell, isReadCell } from '@/queries/libraryGrid'
import { LINE_RATIO, cardWordsOf, linesHeightOf } from '@/layouts/textHeights'
import { OPACITIES, SIZES } from '@/theme/appTheme'
import { themedStyles } from '@/theme/useTheme'

// How tall a touch card's caption stands, from its picture's foot: its title, then its line.
export const touchCaptionHeightOf = (fontScale: number): number =>
  SIZES.space1 + linesHeightOf({ sizes: [SIZES.textSm, SIZES.textXs], fontScale })

// Whether a card has no caption under its picture: a resume card says its words over it.
const isCaptionless = (card: Pick<ShelfCard, 'resume'>): boolean => !!card.resume

type TouchRowCaptionHeightOfProps = {
  cells: readonly GridCell[]
  // How wide each card stands.
  width: number
  fontScale: number
}

/**
 * How tall the captions under a grid's row of touch cards stand: Requests' posters as tall as the
 * fullest one's words, and a row of resume cards none.
 */
export const touchRowCaptionHeightOf = ({
  cells,
  width,
  fontScale,
}: TouchRowCaptionHeightOfProps): number => {
  const upcoming = upcomingRowHeightOf({
    cells,
    width,
    scale: touchCaptionScaleOf(width),
    fontScale,
  })
  if (upcoming !== null) return SIZES.space1 + upcoming
  const isBare = cells.every((cell) => isReadCell(cell) && isCaptionless(cell))
  return isBare ? 0 : touchCaptionHeightOf(fontScale)
}

type TouchCardProps = {
  card: ShelfCard
  width: number
  // On a ground dark in every theme, a studio's page: its words are the picture's pale ones.
  isOverPicture?: boolean
  onPress: () => void
}

// How a card is drawn: a picture with its words beneath, or a resume card with them over it.
const CARD_LOOKS = { plain: 'plain', resume: 'resume' } as const

type CardLook = (typeof CARD_LOOKS)[keyof typeof CARD_LOOKS]

/**
 * A card under the thumb, on a shelf or in a grid: its picture, its title and its line. A card
 * with title art wears it on the picture in the title's place, so the words are left out unless
 * the art fails to load; the card is still named for screen readers. In a library sorted by rating
 * its score is a ring on the picture, since its line says any other value itself. A long press
 * opens its menu.
 */
const PlainCard = ({ card, width, isOverPicture, onPress }: TouchCardProps) => {
  const [failedLogo, setFailedLogo] = useState<string | null>(null)
  const { onLongPress, menu } = useTouchCard({ card })
  const styles = useStyles({ isOverPicture })
  const logo = card.logo ?? null
  const upcoming = card.upcoming ?? null
  const hasLogo = logo !== null && logo.uri !== failedLogo
  const words = cardWordsOf(card)
  const score = scoreOnlyOf(card.sortBadge)
  return (
    <Pressable
      accessibilityLabel={cardLabelOf({ card, badge: score })}
      accessibilityRole="button"
      onLongPress={onLongPress}
      onPress={onPress}
      style={({ pressed }) => [styles.card, { width }, pressed && styles.pressed]}
    >
      <CardPicture
        card={card}
        onLogoError={() => setFailedLogo(logo?.uri ?? null)}
        sortBadge={score}
        width={width}
      />
      {upcoming !== null && (
        <UpcomingCaption
          facts={upcoming}
          scale={touchCaptionScaleOf(width)}
          title={card.title}
          width={width}
        />
      )}
      {upcoming === null && (
        <View>
          {!hasLogo && (
            <Text
              variant={TEXT_VARIANTS.display}
              numberOfLines={words.lines}
              style={[styles.title, { textAlign: words.align }]}
            >
              {card.title}
            </Text>
          )}
          {card.line !== null && (
            <Text numberOfLines={words.lines} style={[styles.line, { textAlign: words.align }]}>
              {card.line}
            </Text>
          )}
        </View>
      )}
      {menu}
    </Pressable>
  )
}

const CARD_VIEWS = {
  [CARD_LOOKS.plain]: PlainCard,
  [CARD_LOOKS.resume]: ResumeCard,
} as const satisfies Record<CardLook, ComponentType<TouchCardProps>>

export const TouchCard = (props: TouchCardProps) => {
  const Look = CARD_VIEWS[isCaptionless(props.card) ? CARD_LOOKS.resume : CARD_LOOKS.plain]
  return <Look {...props} />
}

const useStyles = themedStyles((colours) =>
  StyleSheet.create({
    card: { gap: SIZES.space1 },
    pressed: { opacity: OPACITIES.pressed },
    title: {
      color: colours.text,
      fontSize: SIZES.textSm,
      lineHeight: SIZES.textSm * LINE_RATIO,
    },
    line: { color: colours.muted, fontSize: SIZES.textXs, lineHeight: SIZES.textXs * LINE_RATIO },
  }),
)
