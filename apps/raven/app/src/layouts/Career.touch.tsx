import {
  PERSON_COPY,
  PERSON_VIEWS,
  type PersonView,
  REQUESTS_COPY,
  TIMELINE_COPY,
  isPersonView,
} from '@raven/core'
import {
  type LayoutChangeEvent,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native'
import { useState } from 'react'

import { CardPicture } from '@/layouts/Card'
import {
  type CareerProps,
  type CareerView,
  type CareerViewProps,
  cardsOn,
  filmLabelOf,
  tabWordsOf,
  useCareerTab,
} from '@/layouts/careerKit'
import { equalWidthOf } from '@/layouts/libraryLayout'
import { SCREEN_CLASSES, type ScreenClass } from '@/layouts/screenSizes'
import { Text, TEXT_VARIANTS } from '@/layouts/Text'
import { LINE_RATIO } from '@/layouts/textHeights'
import { TouchCard } from '@/layouts/TouchCard'
import { useScreenClass } from '@/layouts/useScreenClass'
import type { CareerFilm } from '@/queries/career'
import { useAppPrefs } from '@/stores/appPrefs'
import { OPACITIES, SIZES } from '@/theme/appTheme'
import { themedStyles } from '@/theme/useTheme'

// How many films stand side by side: a decade's rows, and the films' posters.
const COLUMNS = {
  [SCREEN_CLASSES.phone]: { rows: 1, posters: 3 },
  [SCREEN_CLASSES.tablet]: { rows: 2, posters: 5 },
  [SCREEN_CLASSES.wide]: { rows: 3, posters: 7 },
} as const satisfies Record<ScreenClass, { rows: number; posters: number }>

const THUMB_WIDTH = 48

const YEAR_WIDTH = 40

const GAP = SIZES.space2

/**
 * The room the career has across the page: the window's until it is laid out, then its own, which
 * a side menu or a turned device changes.
 */
const useRoom = () => {
  const { width } = useWindowDimensions()
  const [room, setRoom] = useState<number | null>(null)
  const onLayout = ({ nativeEvent }: LayoutChangeEvent) => setRoom(nativeEvent.layout.width)
  return { room: room ?? width - SIZES.space3 * 2, onLayout }
}

type JobsProps = Pick<CareerFilm, 'jobs'>

// What they did on a film, a chip each, the directing one filled.
const Jobs = ({ jobs }: JobsProps) => {
  const styles = useStyles()
  return (
    <View style={styles.jobs}>
      {jobs.map(({ department, word, isLead }) => (
        <View key={department} style={[styles.job, isLead && styles.lead]}>
          <Text style={[styles.jobWord, isLead && styles.leadWord]}>{word}</Text>
        </View>
      ))}
    </View>
  )
}

type FilmRowProps = { film: CareerFilm; width: number; onOpen: CareerProps['onOpen'] }

// A film on the timeline: its year, its poster, its name, what they did and who they played.
const FilmRow = ({ film, width, onOpen }: FilmRowProps) => {
  const styles = useStyles()
  const { card, when, jobs, note } = film
  const { check, target, title } = card
  return (
    <Pressable
      accessibilityLabel={filmLabelOf(film)}
      accessibilityRole="button"
      onPress={() => onOpen(target)}
      style={({ pressed }) => [styles.film, { width }, pressed && styles.pressed]}
    >
      <Text style={styles.year}>{when}</Text>
      <CardPicture card={{ ...card, check: null }} width={THUMB_WIDTH} />
      <View style={styles.words}>
        <Text style={styles.title}>{title}</Text>
        {jobs.length > 0 && <Jobs jobs={jobs} />}
        {note !== null && <Text style={styles.note}>{note}</Text>}
        {check !== null && <Text style={styles.note}>{REQUESTS_COPY.request.requested}</Text>}
      </View>
    </Pressable>
  )
}

// A career down the page, newest first, under a heading for each decade; two or three films to a line on a tablet.
const TouchTimeline = ({ career, onOpen }: CareerViewProps) => {
  const styles = useStyles()
  const { room, onLayout } = useRoom()
  const width = equalWidthOf({ room, columns: COLUMNS[useScreenClass()].rows, gap: GAP })
  return (
    <View accessibilityLabel={TIMELINE_COPY.label} onLayout={onLayout} style={styles.decades}>
      {career.decades.map(({ name, titles }) => (
        <View key={name} style={styles.decade}>
          <Text
            variant={TEXT_VARIANTS.display}
            accessibilityRole="header"
            style={styles.decadeName}
          >
            {name}
          </Text>
          <View style={styles.films}>
            {titles.map((film) => (
              <FilmRow key={film.key} film={film} onOpen={onOpen} width={width} />
            ))}
          </View>
        </View>
      ))}
    </View>
  )
}

type PillProps = {
  words: string
  label: string
  count?: number
  isOn: boolean
  onPress: () => void
}

// One of a run of buttons that show one thing at a time, the one shown filled.
const Pill = ({ words, label, count, isOn, onPress }: PillProps) => {
  const styles = useStyles()
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      accessibilityState={{ selected: isOn }}
      onPress={onPress}
      style={({ pressed }) => [styles.pill, isOn && styles.pillOn, pressed && styles.pressed]}
    >
      <Text style={[styles.pillWords, isOn && styles.pillWordsOn]}>{words}</Text>
      {count !== undefined && (
        <Text style={[styles.pillCount, isOn && styles.pillWordsOn]}>{count}</Text>
      )}
    </Pressable>
  )
}

// Their films as posters, under a button for each kind of work where they have more than one.
const TouchFilms = ({ career, tab, onTab, onOpen }: CareerViewProps) => {
  const styles = useStyles()
  const { room, onLayout } = useRoom()
  const width = equalWidthOf({ room, columns: COLUMNS[useScreenClass()].posters, gap: GAP })
  return (
    <View onLayout={onLayout} style={styles.filmsView}>
      {career.tabs.length > 1 && (
        <View style={styles.pills}>
          {career.tabs.map((each) => (
            <Pill
              key={each.key}
              count={each.cards.length}
              isOn={each.key === tab}
              label={TIMELINE_COPY.tabSaid(tabWordsOf(each))}
              onPress={() => onTab(each.key)}
              words={each.title}
            />
          ))}
        </View>
      )}
      <View style={styles.films}>
        {cardsOn({ career, tab }).map((card) => (
          <TouchCard key={card.key} card={card} onPress={() => onOpen(card.target)} width={width} />
        ))}
      </View>
    </View>
  )
}

const CAREER_VIEWS = {
  [PERSON_VIEWS.timeline]: TouchTimeline,
  [PERSON_VIEWS.films]: TouchFilms,
} as const satisfies Record<PersonView, CareerView>

/**
 * A person's filmography on a phone or tablet: a switch between their career timeline and their
 * films by kind of work beside its heading, over whichever is picked. The pick holds for every
 * person.
 */
export const TouchCareer = ({ career, onOpen }: CareerProps) => {
  const styles = useStyles()
  const view = useAppPrefs((state) => state.personView)
  const change = useAppPrefs((state) => state.change)
  const tab = useCareerTab(career)
  const Shown = CAREER_VIEWS[view]
  return (
    <View style={styles.career}>
      <View style={styles.top}>
        <Text variant={TEXT_VARIANTS.display} accessibilityRole="header" style={styles.heading}>
          {PERSON_COPY.filmography}
        </Text>
        <View accessibilityLabel={TIMELINE_COPY.switcher} style={styles.switch}>
          {isPersonView.values.map((option) => (
            <Pill
              key={option}
              isOn={option === view}
              label={TIMELINE_COPY.views[option]}
              onPress={() => change({ personView: option })}
              words={TIMELINE_COPY.views[option]}
            />
          ))}
        </View>
      </View>
      <Shown career={career} onOpen={onOpen} {...tab} />
    </View>
  )
}

const useStyles = themedStyles((colours) =>
  StyleSheet.create({
    career: { gap: SIZES.space3 },
    // The switch keeps to the right of the heading, or under it in a viewer's largest text.
    top: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: SIZES.space2,
    },
    heading: { color: colours.text, fontSize: SIZES.textLg },
    switch: { flexDirection: 'row', gap: SIZES.space0 },
    pressed: { opacity: OPACITIES.pressed },
    filmsView: { gap: SIZES.space3 },
    pills: { flexDirection: 'row', flexWrap: 'wrap', gap: SIZES.space1 },
    pill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SIZES.space1,
      minHeight: SIZES.fieldHeight,
      paddingHorizontal: SIZES.space2,
      borderRadius: SIZES.radius,
      backgroundColor: colours.quiet,
    },
    pillOn: { backgroundColor: colours.accent },
    pillWords: { color: colours.text, fontSize: SIZES.textSm, fontWeight: '600' },
    pillWordsOn: { color: colours.onAccent },
    pillCount: { color: colours.muted, fontSize: SIZES.textXs, fontVariant: ['tabular-nums'] },
    decades: { gap: SIZES.space4 },
    decade: { gap: SIZES.space2 },
    decadeName: { color: colours.muted, fontSize: SIZES.textLg },
    films: { flexDirection: 'row', flexWrap: 'wrap', columnGap: GAP, rowGap: SIZES.space3 },
    film: { flexDirection: 'row', alignItems: 'center', gap: SIZES.space2 },
    year: {
      width: YEAR_WIDTH,
      color: colours.muted,
      fontSize: SIZES.textSm,
      fontVariant: ['tabular-nums'],
    },
    words: { flex: 1, gap: SIZES.space0 },
    title: { color: colours.text, fontSize: SIZES.text, lineHeight: SIZES.text * LINE_RATIO },
    note: { color: colours.muted, fontSize: SIZES.textXs, lineHeight: SIZES.textXs * LINE_RATIO },
    jobs: { flexDirection: 'row', flexWrap: 'wrap', gap: SIZES.space0 },
    job: {
      paddingHorizontal: SIZES.space1,
      borderRadius: SIZES.radiusPill,
      borderWidth: 1,
      borderColor: colours.muted,
    },
    lead: { borderColor: colours.text, backgroundColor: colours.text },
    jobWord: {
      color: colours.text,
      fontSize: SIZES.textXs,
      lineHeight: SIZES.textXs * LINE_RATIO,
      fontWeight: '600',
    },
    leadWord: { color: colours.ground },
  }),
)
