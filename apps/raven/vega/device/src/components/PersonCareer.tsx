import {
  type FilmographyDepartment,
  type FilmographyEntry,
  PERSON_COPY,
  type FilmTab,
  PERSON_VIEWS,
  type PersonDetails,
  TIMELINE_COPY,
  isPersonView,
  timelineLegendOf,
  timelineTitlesOf,
} from '@raven/core'
import { useCallback, useMemo, useState } from 'react'
import { FlatList, StyleSheet, Text, View } from 'react-native'

import { ActionButton } from '@/components/ActionButton'
import { CareerRowView } from '@/components/CareerRow'
import { PersonHeader } from '@/components/PersonHeader'
import { useNavigation } from '@/navigation/navigation'
import { SCREEN_KINDS } from '@/navigation/screens'
import { type CareerCard, careerRowsOf, rowLeftFrom } from '@/person/careerRows'
import { usePersonView } from '@/person/personView'
import { useRequests } from '@/queries/queries'
import { COLOURS, FONT_SIZES, POSTER_GRID, SPACE } from '@/theme/tokens'

// The rows drawn as the page opens, which fill the screen; the rest are drawn as the remote nears them.
const FIRST_ROWS = 2

type PersonCareerProps = {
  person: PersonDetails
  entries: readonly FilmographyEntry[]
  // The same titles by kind of work.
  tabs: readonly FilmTab[]
  // The kind of work the films open on.
  opensOn: FilmographyDepartment
  leftFrom: string | null
}

/**
 * Someone's whole filmography, as every other Raven has it: their career along a line of years,
 * or, by the switch beside its heading, their films by kind of work. The page opens with the
 * remote on the view that is lit, and Back from a title's page lands on the card that opened it.
 */
export const PersonCareer = ({ person, entries, tabs, opensOn, leftFrom }: PersonCareerProps) => {
  const open = useNavigation((state) => state.open)
  const replace = useNavigation((state) => state.replace)
  const view = usePersonView((state) => state.view)
  const setView = usePersonView((state) => state.setView)
  const [department, setDepartment] = useState(opensOn)
  // Whether the remote is still to be put on something: only until it has been on a card, or a button here was pressed.
  const [isOpening, setOpening] = useState(true)
  const { data: list } = useRequests()

  const titles = useMemo(() => timelineTitlesOf(entries), [entries])
  const rows = useMemo(
    () => careerRowsOf({ view, titles, tabs, department, list }),
    [view, titles, tabs, department, list],
  )
  const openingRow = rowLeftFrom({ rows, leftFrom })
  const openingKey = isOpening && openingRow >= 0 ? leftFrom : null

  const legend = timelineLegendOf(titles)
  const isOnFilms = view === PERSON_VIEWS.films

  const onOpen = useCallback(
    (card: CareerCard) => {
      replace({ kind: SCREEN_KINDS.person, personId: person.id, department, leftFrom: card.key })
      open(card.opens)
    },
    [replace, open, person.id, department],
  )

  const onFocused = useCallback(() => setOpening(false), [])

  return (
    <FlatList
      data={rows}
      keyExtractor={({ key }) => key}
      renderItem={({ item }) => (
        <CareerRowView
          view={item.view}
          row={item}
          openingKey={openingKey}
          onFocused={onFocused}
          onOpen={onOpen}
        />
      )}
      // Enough to hold the card the page was left from, however far down it stands.
      initialNumToRender={Math.max(0, openingRow) + FIRST_ROWS}
      contentContainerStyle={styles.page}
      ListHeaderComponent={
        <View style={styles.header}>
          <PersonHeader person={person} />
          <View style={styles.top}>
            <Text accessibilityRole="header" style={styles.heading}>
              {PERSON_COPY.filmography}
            </Text>
            <View accessibilityLabel={TIMELINE_COPY.switcher} style={styles.buttons}>
              {isPersonView.values.map((option) => (
                <ActionButton
                  key={option}
                  label={TIMELINE_COPY.views[option]}
                  isOn={option === view}
                  hasTVPreferredFocus={isOpening && openingRow < 0 && option === view}
                  onPress={() => {
                    setOpening(false)
                    setView(option)
                  }}
                />
              ))}
            </View>
          </View>
          {isOnFilms && tabs.length > 1 && (
            <View style={styles.buttons}>
              {tabs.map((tab) => (
                <ActionButton
                  key={tab.department}
                  label={TIMELINE_COPY.tab({ name: tab.name, count: tab.films.length })}
                  accessibilityLabel={TIMELINE_COPY.tabSaid({
                    name: tab.name,
                    count: tab.films.length,
                  })}
                  isOn={tab.department === department}
                  onPress={() => {
                    setOpening(false)
                    setDepartment(tab.department)
                  }}
                />
              ))}
            </View>
          )}
          {!isOnFilms && legend !== null && <Text style={styles.legend}>{legend}</Text>}
        </View>
      }
    />
  )
}

const styles = StyleSheet.create({
  page: { gap: POSTER_GRID.down, padding: SPACE.edge },
  header: { gap: SPACE.large },
  top: { flexDirection: 'row', alignItems: 'center', gap: SPACE.large },
  heading: { color: COLOURS.bark, fontSize: FONT_SIZES.title },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.medium },
  legend: { color: COLOURS.lichen, fontSize: FONT_SIZES.body },
})
