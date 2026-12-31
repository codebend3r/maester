import { PERSON_VIEWS, type PersonView } from '@raven/core'
import { type ComponentType, createElement, memo } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'

import { PosterCard, PosterFrame, posterSaidOf } from '@/components/PosterCard'
import type { CareerCard, CareerRow, LineCard } from '@/person/careerRows'
import { CAREER_LINE, COLOURS, POSTER_GRID, RADII, REQUEST_POSTER, SPACE } from '@/theme/tokens'

export type OpenCareerCard = (card: CareerCard) => void

type LineFilmProps = {
  card: LineCard
  // Whether its run leaves room over the line.
  hasAbove: boolean
  isOpening: boolean
  onFocused: () => void
  onOpen: OpenCareerCard
}

type FilmFaceProps = { card: LineCard; isFocused: boolean }

// A film's poster, its name, and what they did on it on that side of the line.
const FilmFace = ({ card: { title, poster, isRequested, fact }, isFocused }: FilmFaceProps) => (
  <View style={styles.face}>
    <PosterFrame
      title={title}
      poster={poster}
      size={CAREER_LINE.poster}
      isRequested={isRequested}
      isFocused={isFocused}
    />
    <Text numberOfLines={2} style={styles.name}>
      {title}
    </Text>
    {fact !== null && (
      <Text numberOfLines={2} style={styles.words}>
        {fact}
      </Text>
    )}
  </View>
)

/**
 * A film's place on the line, one press from its top to its foot, so Left and Right go film by
 * film in the order of the years whichever side of the line each stands on.
 */
const LineFilm = ({ card, hasAbove, isOpening, onFocused, onOpen }: LineFilmProps) => {
  const { title, line, when, isRequested, isBelow, plate } = card
  return (
    <Pressable
      hasTVPreferredFocus={isOpening}
      onFocus={onFocused}
      onPress={() => onOpen(card)}
      accessibilityRole="button"
      accessibilityLabel={posterSaidOf({ title, facts: line, isRequested })}
      style={styles.place}
    >
      {({ focused }) => (
        <>
          {hasAbove && (
            <View style={styles.over}>
              {!isBelow && <FilmFace card={card} isFocused={focused} />}
            </View>
          )}
          <View style={styles.tick}>
            <Text style={[styles.when, focused && styles.whenFocused]}>{when}</Text>
          </View>
          {isBelow && <FilmFace card={card} isFocused={focused} />}
          {plate !== null && (
            <View style={styles.plate}>
              <Text numberOfLines={3} style={styles.name}>
                {plate}
              </Text>
            </View>
          )}
        </>
      )}
    </Pressable>
  )
}

type RowProps<V extends PersonView> = {
  row: CareerRow<V>
  // The card the remote starts on; null for none on the page.
  openingKey: string | null
  // The remote has come onto a card, so no card drawn later may take it.
  onFocused: () => void
  onOpen: OpenCareerCard
}

// A run of the line of years, whose places touch so the line runs unbroken across the screen.
const LineRow = ({
  row,
  openingKey,
  onFocused,
  onOpen,
}: RowProps<typeof PERSON_VIEWS.timeline>) => (
  <View style={styles.line}>
    {row.cards.map((card) => (
      <LineFilm
        key={card.key}
        card={card}
        hasAbove={row.hasAbove}
        isOpening={card.key === openingKey}
        onFocused={onFocused}
        onOpen={onOpen}
      />
    ))}
  </View>
)

// A row of one kind of work's posters, each over its name, its year and their part in it.
const PosterRow = ({ row, openingKey, onFocused, onOpen }: RowProps<typeof PERSON_VIEWS.films>) => (
  <View style={styles.posters}>
    {row.cards.map((card) => (
      <PosterCard
        key={card.key}
        title={card.title}
        poster={card.poster}
        isRequested={card.isRequested}
        size={REQUEST_POSTER}
        hasTVPreferredFocus={card.key === openingKey}
        onFocus={onFocused}
        onPress={() => onOpen(card)}
      >
        <Text numberOfLines={1} style={styles.name}>
          {card.title}
        </Text>
        <Text numberOfLines={2} style={styles.words}>
          {card.line}
        </Text>
      </PosterCard>
    ))}
  </View>
)

type CareerRowViews = { [V in PersonView]: ComponentType<RowProps<V>> }

const ROW_VIEWS = {
  [PERSON_VIEWS.timeline]: LineRow,
  [PERSON_VIEWS.films]: PosterRow,
} as const satisfies CareerRowViews

type CareerRowViewProps<V extends PersonView> = RowProps<V> & { view: V }

const CareerRowOf = <V extends PersonView>({ view, ...props }: CareerRowViewProps<V>) => {
  // createElement keeps the map's entry and its props tied to the one `view`, which JSX loses.
  const views: CareerRowViews = ROW_VIEWS
  return createElement<RowProps<V>>(views[view], props)
}

// A row of someone's career in the view it was made for, drawn again only when it changes.
export const CareerRowView = memo(CareerRowOf)
CareerRowView.displayName = 'CareerRowView'

const styles = StyleSheet.create({
  posters: { flexDirection: 'row', gap: POSTER_GRID.across },
  line: { flexDirection: 'row' },
  place: { width: CAREER_LINE.place },
  over: { height: CAREER_LINE.over },
  face: { width: CAREER_LINE.poster.width, gap: SPACE.small },
  name: { ...CAREER_LINE.words, color: COLOURS.bark },
  words: { ...CAREER_LINE.words, color: COLOURS.lichen },
  tick: {
    borderTopWidth: CAREER_LINE.rule,
    borderTopColor: COLOURS.mossLine,
    paddingVertical: SPACE.small,
  },
  when: { ...CAREER_LINE.words, color: COLOURS.lichen, fontWeight: 'bold' },
  whenFocused: { color: COLOURS.bark },
  plate: {
    width: CAREER_LINE.poster.width,
    padding: SPACE.small,
    borderRadius: RADII.card,
    backgroundColor: COLOURS.moss,
  },
})
