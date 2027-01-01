import { STANDING_TONES, type StandingTone } from '@raven/core'
import { StyleSheet, Text, View } from 'react-native'

import { PosterCard } from '@/components/PosterCard'
import { RatingStrip } from '@/components/RatingStrip'
import { ReleaseDate } from '@/components/ReleaseDate'
import { stripScoresOf } from '@/item/scoreCells'
import { useNavigation } from '@/navigation/navigation'
import type { RequestCard } from '@/requests/requestModels'
import { api } from '@/server/server'
import { COLOURS, RADII, REQUEST_CARD, REQUEST_POSTER } from '@/theme/tokens'

const { dot: DOT } = REQUEST_CARD

// The dot before where a request stands, in the web's colours.
const STANDING_COLOURS = {
  [STANDING_TONES.good]: COLOURS.fern,
  [STANDING_TONES.waiting]: COLOURS.amber,
  [STANDING_TONES.quiet]: COLOURS.mossLine,
} as const satisfies Record<StandingTone, string>

// What a card says after its title's name: its scores, its notes and where its request stands.
const saidFactsOf = ({ ratings, notes, standing }: RequestCard): string | null =>
  [...stripScoresOf(ratings).map(({ said }) => said), notes, standing?.label ?? null]
    .filter((fact) => fact !== null)
    .join(', ') || null

type RequestPosterProps = {
  card: RequestCard
  hasTVPreferredFocus?: boolean
  onFocus?: () => void
  // What to do as the card is pressed, before its screen opens over this one.
  onLeave?: () => void
}

/**
 * A title on Requests, the same on every one of its pages, as the web's card: its poster, its
 * name on one line, the day it comes out, its scores in one small strip, its notes, then where its
 * request stands behind a dot in its colour. All of it is what the remote is on, so the page
 * scrolls to the whole card and never to its poster alone.
 */
export const RequestPoster = ({
  card,
  hasTVPreferredFocus = false,
  onFocus,
  onLeave,
}: RequestPosterProps) => {
  const open = useNavigation((state) => state.open)
  return (
    <PosterCard
      title={card.title}
      poster={card.poster === null ? null : api.tmdbPosterSources(card.poster).src}
      isRequested={card.isRequested}
      size={REQUEST_POSTER}
      saidFacts={saidFactsOf(card)}
      hasTVPreferredFocus={hasTVPreferredFocus}
      onFocus={onFocus}
      onPress={() => {
        onLeave?.()
        open(card.opens)
      }}
    >
      <Text numberOfLines={1} style={styles.name}>
        {card.title}
      </Text>
      <ReleaseDate released={card.released} isReading={card.isReleaseReading} />
      <RatingStrip ratings={card.ratings} width={REQUEST_POSTER.width} />
      {card.notes !== null && (
        <Text numberOfLines={2} style={styles.notes}>
          {card.notes}
        </Text>
      )}
      {card.standing !== null && (
        <View style={styles.standing}>
          <View style={[styles.dot, { backgroundColor: STANDING_COLOURS[card.standing.tone] }]} />
          <Text numberOfLines={2} style={styles.status}>
            {card.standing.label}
          </Text>
        </View>
      )}
    </PosterCard>
  )
}

const styles = StyleSheet.create({
  name: { ...REQUEST_CARD.name, color: COLOURS.bark, fontWeight: '500' },
  notes: { ...REQUEST_CARD.day, color: COLOURS.lichen },
  standing: { flexDirection: 'row', gap: DOT.gap },
  // Level with the middle of the first row, however many the words take.
  dot: {
    top: (REQUEST_CARD.day.lineHeight - DOT.size) / 2,
    width: DOT.size,
    height: DOT.size,
    borderRadius: RADII.pill,
  },
  status: { ...REQUEST_CARD.day, flex: 1, color: COLOURS.bark, fontWeight: '500' },
})
