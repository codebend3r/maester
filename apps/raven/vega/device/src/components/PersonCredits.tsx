import { FILMOGRAPHY_STATES, PERSON_COPY, type PersonDetails } from '@raven/core'
import { ScrollView, StyleSheet, Text, View } from 'react-native'

import { FoundShelves } from '@/components/FoundShelves'
import { PersonHeader } from '@/components/PersonHeader'
import { Message } from '@/components/StatusViews'
import { useNavigation } from '@/navigation/navigation'
import { type Screen, SCREEN_KINDS } from '@/navigation/screens'
import { creditShelvesOf } from '@/search/searchShelves'
import { COLOURS, FONT_SIZES, SPACE } from '@/theme/tokens'

type NoteOfProps = Pick<PersonDetails, 'name' | 'filmography'>

// Why the page has no whole filmography.
const NOTES = {
  [FILMOGRAPHY_STATES.pending]: PERSON_COPY.fetchingFilmography,
  [FILMOGRAPHY_STATES.unavailable]: () => PERSON_COPY.tmdbUnreachable,
  [FILMOGRAPHY_STATES.ready]: PERSON_COPY.noTitles,
} as const satisfies Record<NoteOfProps['filmography']['state'], (name: string) => string>

type PersonCreditsProps = {
  person: PersonDetails
  screen: Screen<typeof SCREEN_KINDS.person>
}

// What the libraries hold of someone's, by kind of work, while there is no whole filmography to show.
export const PersonCredits = ({ person, screen }: PersonCreditsProps) => {
  const open = useNavigation((state) => state.open)
  const replace = useNavigation((state) => state.replace)
  const shelves = creditShelvesOf(person)
  return (
    <ScrollView contentContainerStyle={styles.page}>
      <View style={styles.header}>
        <PersonHeader person={person} />
        <Text style={styles.note}>{NOTES[person.filmography.state](person.name)}</Text>
      </View>
      {shelves.length === 0 && <Message message={PERSON_COPY.nothingCredits(person.name)} />}
      <FoundShelves
        shelves={shelves}
        openingKey={screen.leftFrom ?? shelves[0]?.cards[0]?.key ?? null}
        onOpen={(opened) => {
          replace({ ...screen, leftFrom: opened.leftFrom })
          open(opened.screen)
        }}
      />
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  page: { gap: SPACE.large, paddingVertical: SPACE.edge },
  header: { gap: SPACE.medium, paddingHorizontal: SPACE.edge },
  note: { color: COLOURS.lichen, fontSize: FONT_SIZES.body },
})
