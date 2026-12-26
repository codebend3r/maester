import { RATING_SOURCES, type Rating, scoreBarPercent, scoreFigure } from '@raven/core'
import { RATING_PANEL_SHARED_COPY } from '@raven/ui/headless'
import { StyleSheet, View } from 'react-native'

import { PANEL_BORDER_WIDTH, panelFrameOf } from '@/layouts/RatingPanel'
import { Text, TEXT_VARIANTS } from '@/layouts/Text'
import { LINE_RATIO } from '@/layouts/textHeights'
import { RATING_COLOURS, SIZES } from '@/theme/appTheme'
import { themedStyles } from '@/theme/useTheme'

// How large the badge's words are beside its line's, so the badge stands no taller than the line.
const WORDS_SHARE = 0.75

const BAR_HEIGHT = 2

type RatingBadgeProps = {
  rating: Rating
  // The type size of the line it stands on.
  line: number
}

/**
 * One score on a row's line of facts, the web's: its number, its scale and its source's name in a
 * small frame, its bar along the frame's foot. The Metascore goes unnamed, as on the web, since
 * libraries show it by default.
 */
export const RatingBadge = ({ rating, line }: RatingBadgeProps) => {
  const styles = useStyles()
  const { shown, short } = RATING_PANEL_SHARED_COPY.sources[rating.source]
  const size = line * WORDS_SHARE
  const words = { fontSize: size, lineHeight: size * LINE_RATIO }
  return (
    <View style={styles.badge}>
      <View style={styles.words}>
        <Text style={[styles.figure, words]} variant={TEXT_VARIANTS.display}>
          {scoreFigure(rating)}
        </Text>
        <Text style={[styles.scale, words]}>{shown}</Text>
        {rating.source !== RATING_SOURCES.metacritic && (
          <Text style={[styles.scale, words]}>{short}</Text>
        )}
      </View>
      <View style={styles.track}>
        <View
          style={{
            width: `${scoreBarPercent(rating)}%`,
            height: BAR_HEIGHT,
            backgroundColor: RATING_COLOURS[rating.source],
          }}
        />
      </View>
    </View>
  )
}

const useStyles = themedStyles((colours) =>
  StyleSheet.create({
    badge: { ...panelFrameOf(colours), borderRadius: SIZES.radiusSm },
    words: { flexDirection: 'row', gap: PANEL_BORDER_WIDTH * 2, paddingHorizontal: SIZES.space0 },
    figure: { color: colours.text },
    scale: { color: colours.muted, fontWeight: '600' },
    track: { height: BAR_HEIGHT, backgroundColor: colours.track },
  }),
)
