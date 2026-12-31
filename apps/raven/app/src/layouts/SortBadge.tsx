import { scoreBarPercent, scoreFigure } from '@raven/core'
import { KeyedView, type ViewOf, type ViewsOf } from '@raven/ui/headless'
import { StyleSheet, View } from 'react-native'

import { Ring } from '@/layouts/Ring'
import { type SortBadgeFit, sortBadgeFitOf } from '@/layouts/sortBadgeFit'
import { Text } from '@/layouts/Text'
import { LINE_RATIO } from '@/layouts/textHeights'
import {
  type SortBadge,
  type SortBadgeKind,
  type SortBadges,
  SORT_BADGES,
} from '@/queries/sortBadge'
import { DEVICE_INPUT } from '@/platform/devicePlatform'
import { RATING_COLOURS } from '@/theme/appTheme'
import { tvSize } from '@/theme/tvSizes'
import { pictureStyles, useTheme } from '@/theme/useTheme'

type BadgeFaceProps<Kind extends SortBadgeKind> = { badge: SortBadges[Kind]; fit: SortBadgeFit }

type ScoreRingProps = BadgeFaceProps<typeof SORT_BADGES.score>

// A score as the web's ring: filled as far round as it goes in the listing's source's colour.
const ScoreRing = ({ badge, fit: { ring } }: ScoreRingProps) => {
  const styles = useStyles()
  const track = useTheme((theme) => theme.overPicture.track)
  return (
    <View
      style={[styles.ring, { width: ring.size, height: ring.size, borderRadius: ring.size / 2 }]}
    >
      <View style={StyleSheet.absoluteFill}>
        <Ring
          arc={RATING_COLOURS[badge.source]}
          line={ring.band}
          share={scoreBarPercent(badge.score) / 100}
          size={ring.size}
          track={track}
        />
      </View>
      <Text allowFontScaling={false} style={[styles.figure, { fontSize: ring.figure }]}>
        {scoreFigure(badge.score)}
      </Text>
    </View>
  )
}

type WordsPillProps = BadgeFaceProps<typeof SORT_BADGES.words>

// Any other value as a pill of the picture's dark glass.
const WordsPill = ({ badge, fit: { pill } }: WordsPillProps) => {
  const styles = useStyles()
  const lineHeight = pill.words * LINE_RATIO
  return (
    <View
      style={[
        styles.pill,
        {
          maxWidth: pill.most,
          paddingVertical: pill.over,
          paddingHorizontal: pill.beside,
          borderRadius: lineHeight / 2 + pill.over,
        },
      ]}
    >
      <Text
        allowFontScaling={false}
        numberOfLines={1}
        style={[styles.words, { fontSize: pill.words, lineHeight }]}
      >
        {badge.text}
      </Text>
    </View>
  )
}

// Each kind's face props, or only `Kinds`' for a builder generic over the kind.
type BadgeFacesProps<Kinds extends SortBadgeKind = SortBadgeKind> = {
  [Kind in Kinds]: BadgeFaceProps<Kind>
}

const BADGE_FACES = {
  [SORT_BADGES.score]: ScoreRing,
  [SORT_BADGES.words]: WordsPill,
} as const satisfies ViewsOf<BadgeFacesProps>

type BadgeFaceOfProps<Kind extends SortBadgeKind> = BadgeFaceProps<Kind> & { kind: Kind }

// A badge as its kind's face, so each face is handed its own kind of badge.
const badgeFaceOf = <Kind extends SortBadgeKind>({
  kind,
  badge,
  fit,
}: BadgeFaceOfProps<Kind>): ViewOf<BadgeFacesProps<Kind>, Kind> => ({
  key: kind,
  props: { badge, fit },
})

type SortBadgeMarkProps = {
  badge: SortBadge
  // The poster's width.
  width: number
}

/**
 * The value a library is sorted by, over the foot corner of a poster that its check, its
 * progress line and its title art leave free, so every cover shows why it stands where it does.
 * Its card says it aloud. Its type keeps its size whatever the viewer's text size, since the
 * poster it has to fit does.
 */
export const SortBadgeMark = ({ badge, width }: SortBadgeMarkProps) => {
  const fit = sortBadgeFitOf({ input: DEVICE_INPUT, width, point: tvSize(1) })
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      style={[styles.corner, { left: fit.inset, bottom: fit.inset }]}
    >
      <KeyedView<BadgeFacesProps>
        view={badgeFaceOf({ kind: badge.kind, badge, fit })}
        views={BADGE_FACES}
      />
    </View>
  )
}

const styles = StyleSheet.create({ corner: { position: 'absolute' } })

const useStyles = pictureStyles((colours) =>
  StyleSheet.create({
    ring: { alignItems: 'center', justifyContent: 'center', backgroundColor: colours.quiet },
    figure: { color: colours.text, fontVariant: ['tabular-nums'], fontWeight: 'bold' },
    pill: { backgroundColor: colours.quiet },
    // Bold, the one heavier weight the face has on Android, where a semibold falls back to regular.
    words: { color: colours.text, fontVariant: ['tabular-nums'], fontWeight: 'bold' },
  }),
)
