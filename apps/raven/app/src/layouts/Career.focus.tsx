import {
  PERSON_COPY,
  PERSON_VIEWS,
  type PersonView,
  TIMELINE_COPY,
  TIMELINE_LANES,
  filmRowsOf,
  isPersonView,
} from '@raven/core'
import { type ComponentRef, useRef, useState } from 'react'
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native'

import { useTvCard } from '@/cardMenu/useTvCard'
import { CardPicture, pictureHeightOf } from '@/layouts/Card'
import {
  type CareerProps,
  type CareerView,
  type CareerViewProps,
  cardsOn,
  filmLabelOf,
  tabWordsOf,
  useCareerTab,
} from '@/layouts/careerKit'
import { useOpeningFocus } from '@/layouts/focus'
import { FocusBand } from '@/layouts/FocusBand'
import { FocusCard, TV_WATCHED_BADGE } from '@/layouts/FocusCard'
import { Text, TEXT_VARIANTS } from '@/layouts/Text'
import { LINE_RATIO, linesHeightOf } from '@/layouts/textHeights'
import { PlateButton } from '@/layouts/tvControls'
import { CARD_SHAPES, type ShelfCard } from '@/queries/cards'
import type { CareerFilm } from '@/queries/career'
import { useAppPrefs } from '@/stores/appPrefs'
import { TV_GUTTER, TV_SIZES } from '@/theme/tvSizes'
import { themedStyles } from '@/theme/useTheme'

// How many films stand side by side: on each run of the line, and in each row of posters.
const COLUMNS = { line: 8, posters: 7 } as const

// How many rows are drawn below the one the remote is on, so Down always finds the next.
const ROWS_AHEAD = 3

/**
 * How many of a career's rows are drawn: down to a few past the furthest the remote has been. A
 * career can run to two hundred films, and a TV slows with every picture it holds; only the remote
 * moves a TV's page, so nothing undrawn is ever in reach.
 */
const useRowsReached = () => {
  const [furthest, setFurthest] = useState(0)
  return {
    drawn: furthest + 1 + ROWS_AHEAD,
    onReached: (row: number) => setFurthest((reached) => Math.max(reached, row)),
  }
}

// The lines of words a film on the line stands over: its name's two, then two of what they did.
const CAPTION_LINES = [TV_SIZES.text, TV_SIZES.text, TV_SIZES.textSm, TV_SIZES.textSm]

type LineFilmProps = {
  film: CareerFilm
  // How wide its column of the line stands, and how tall its half over the line is; 0 for a run with nothing there.
  width: number
  above: number
  onFocused: () => void
  onOpen: CareerProps['onOpen']
}

type FilmFaceProps = Pick<LineFilmProps, 'film' | 'width'> & { isFocused: boolean }

// A film's poster, its name, and what they did on it on that side of the line.
const FilmFace = ({ film, width, isFocused }: FilmFaceProps) => {
  const styles = useStyles()
  return (
    <View style={styles.face}>
      <CardPicture
        badge={TV_WATCHED_BADGE}
        card={film.card}
        radius={TV_SIZES.radius}
        ring={isFocused ? TV_SIZES.tvFocusRing : 0}
        width={width}
      />
      <Text numberOfLines={2} style={[styles.title, isFocused && styles.focusedTitle]}>
        {film.card.title}
      </Text>
      {film.fact !== null && (
        <Text numberOfLines={2} style={styles.fact}>
          {film.fact}
        </Text>
      )}
    </View>
  )
}

/**
 * A film's column of the line, one press from its top to its foot, so Left and Right go film by
 * film in the order of the years whichever side of the line each stands on.
 */
const LineFilm = ({ film, width, above, onFocused, onOpen }: LineFilmProps) => {
  const styles = useStyles()
  const view = useRef<ComponentRef<typeof Pressable>>(null)
  const { card, key, lane, plate, when } = film
  const tvCard = useTvCard({
    card,
    place: `film:${key}`,
    view,
    onPress: () => onOpen(card.target),
  })
  const isBelow = lane === TIMELINE_LANES.screen
  const face = <FilmFace film={film} isFocused={tvCard.isFocused} width={width - TV_SIZES.space3} />
  return (
    <Pressable
      ref={view}
      accessibilityLabel={filmLabelOf(film)}
      accessibilityRole="button"
      onBlur={tvCard.onBlur}
      onFocus={() => {
        tvCard.onFocus()
        onFocused()
      }}
      onPress={tvCard.onPress}
      style={{ width }}
    >
      {above > 0 && <View style={{ height: above }}>{!isBelow && face}</View>}
      <View style={styles.tick}>
        <Text style={[styles.when, tvCard.isFocused && styles.focusedTitle]}>{when}</Text>
      </View>
      {isBelow && face}
      {plate !== null && (
        <View style={styles.plate}>
          <Text numberOfLines={3} style={styles.plateWords}>
            {plate}
          </Text>
        </View>
      )}
      {tvCard.menu}
    </Pressable>
  )
}

/**
 * A career along a line of years, oldest first, which carries on under itself where it runs out
 * of screen: what they directed over the line, what they acted in under it, and who they played
 * in a film they also directed under its year.
 */
const FocusTimeline = ({ career, onOpen }: CareerViewProps) => {
  const styles = useStyles()
  const { width: window, fontScale } = useWindowDimensions()
  const { drawn, onReached } = useRowsReached()
  const width = (window - TV_GUTTER * 2) / COLUMNS.line
  const faceHeight =
    pictureHeightOf({ shape: CARD_SHAPES.poster, width: width - TV_SIZES.space3 }) +
    TV_SIZES.space1 * 2 +
    linesHeightOf({ sizes: CAPTION_LINES, fontScale })
  const rows = filmRowsOf({ films: career.line, columns: COLUMNS.line })
  return (
    <>
      {career.legend !== null && <Text style={[styles.fact, styles.padded]}>{career.legend}</Text>}
      {rows.slice(0, drawn).map((films, row) => {
        const hasAbove = films.some(({ lane }) => lane === TIMELINE_LANES.behind)
        return (
          <FocusBand key={films[0]?.key ?? row}>
            <View style={[styles.run, styles.padded]}>
              {films.map((film) => (
                <LineFilm
                  key={film.key}
                  above={hasAbove ? faceHeight : 0}
                  film={film}
                  onFocused={() => onReached(row)}
                  onOpen={onOpen}
                  width={width}
                />
              ))}
            </View>
          </FocusBand>
        )
      })}
    </>
  )
}

type PosterRowsProps = { cards: readonly ShelfCard[]; onOpen: CareerProps['onOpen'] }

// One kind of work's films, a row of posters at a time.
const PosterRows = ({ cards, onOpen }: PosterRowsProps) => {
  const styles = useStyles()
  const { width: window } = useWindowDimensions()
  const { drawn, onReached } = useRowsReached()
  const room = window - TV_GUTTER * 2 - TV_SIZES.space4 * (COLUMNS.posters - 1)
  return filmRowsOf({ films: cards, columns: COLUMNS.posters })
    .slice(0, drawn)
    .map((films, row) => (
      <FocusBand key={films[0]?.key ?? row}>
        {/* A card's focus rises to its row, which says how far down the remote has been. */}
        <View onFocus={() => onReached(row)} style={[styles.posters, styles.padded]}>
          {films.map((card) => (
            <FocusCard
              key={card.key}
              card={card}
              isPreferred={false}
              onPress={() => onOpen(card.target)}
              width={room / COLUMNS.posters}
            />
          ))}
        </View>
      </FocusBand>
    ))
}

// Their films as posters, under a plate for each kind of work where they have more than one.
const FocusFilms = ({ career, tab, onTab, onOpen }: CareerViewProps) => {
  const styles = useStyles()
  const { settle } = useOpeningFocus()
  return (
    <>
      {career.tabs.length > 1 && (
        <FocusBand>
          <View style={[styles.plates, styles.padded]}>
            {career.tabs.map((each) => (
              <PlateButton
                key={each.key}
                isOn={each.key === tab}
                label={TIMELINE_COPY.tabSaid(tabWordsOf(each))}
                onFocused={settle}
                onPress={() => onTab(each.key)}
                text={TIMELINE_COPY.tab(tabWordsOf(each))}
              />
            ))}
          </View>
        </FocusBand>
      )}
      <PosterRows key={tab} cards={cardsOn({ career, tab })} onOpen={onOpen} />
    </>
  )
}

const CAREER_VIEWS = {
  [PERSON_VIEWS.timeline]: FocusTimeline,
  [PERSON_VIEWS.films]: FocusFilms,
} as const satisfies Record<PersonView, CareerView>

/**
 * A person's filmography on a TV: a plate each for their career timeline and their films by kind
 * of work beside its heading, over whichever is picked. The page opens with the remote on the
 * plate that is lit, so who they are stays on the screen; the pick holds for every person.
 */
export const FocusCareer = ({ career, onOpen }: CareerProps) => {
  const styles = useStyles()
  const { isOpening, settle } = useOpeningFocus()
  const view = useAppPrefs((state) => state.personView)
  const change = useAppPrefs((state) => state.change)
  const tab = useCareerTab(career)
  const Shown = CAREER_VIEWS[view]
  return (
    <View style={styles.career}>
      <FocusBand>
        <View style={[styles.top, styles.padded]}>
          <Text variant={TEXT_VARIANTS.display} accessibilityRole="header" style={styles.heading}>
            {PERSON_COPY.filmography}
          </Text>
          <View accessibilityLabel={TIMELINE_COPY.switcher} style={styles.plates}>
            {isPersonView.values.map((option) => (
              <PlateButton
                key={option}
                isOn={option === view}
                isPreferred={isOpening && option === view}
                label={TIMELINE_COPY.views[option]}
                onFocused={settle}
                onPress={() => change({ personView: option })}
                text={TIMELINE_COPY.views[option]}
              />
            ))}
          </View>
        </View>
      </FocusBand>
      <Shown career={career} onOpen={onOpen} {...tab} />
    </View>
  )
}

const useStyles = themedStyles((colours) =>
  StyleSheet.create({
    career: { gap: TV_SIZES.space4 },
    padded: { paddingHorizontal: TV_GUTTER },
    top: { flexDirection: 'row', alignItems: 'center', gap: TV_SIZES.space5 },
    heading: { color: colours.text, fontSize: TV_SIZES.textXl },
    plates: { flexDirection: 'row', flexWrap: 'wrap', gap: TV_SIZES.space2 },
    posters: { flexDirection: 'row', gap: TV_SIZES.space4, paddingVertical: TV_SIZES.space2 },
    // The columns touch, so the line over each year runs unbroken across the screen.
    run: { flexDirection: 'row', alignItems: 'flex-start', paddingVertical: TV_SIZES.space2 },
    face: { gap: TV_SIZES.space1 },
    title: {
      color: colours.muted,
      fontSize: TV_SIZES.text,
      lineHeight: TV_SIZES.text * LINE_RATIO,
    },
    focusedTitle: { color: colours.text },
    fact: {
      color: colours.muted,
      fontSize: TV_SIZES.textSm,
      lineHeight: TV_SIZES.textSm * LINE_RATIO,
    },
    tick: {
      borderTopWidth: TV_SIZES.tabRule,
      borderTopColor: colours.muted,
      paddingVertical: TV_SIZES.space1,
    },
    when: {
      color: colours.muted,
      fontSize: TV_SIZES.text,
      fontWeight: '600',
      fontVariant: ['tabular-nums'],
    },
    // Who they played in a film that stands over the line.
    plate: {
      marginRight: TV_SIZES.space3,
      padding: TV_SIZES.space1,
      borderRadius: TV_SIZES.radiusSm,
      backgroundColor: colours.quiet,
    },
    plateWords: {
      color: colours.text,
      fontSize: TV_SIZES.textSm,
      lineHeight: TV_SIZES.textSm * LINE_RATIO,
    },
  }),
)
