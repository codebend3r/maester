import {
  PERSON_COPY,
  type PersonDetails,
  lifeLineOf,
  localDayOf,
  personEyebrowOf,
} from '@raven/core'
import { useState } from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'

import { FoundShelves } from '@/components/FoundShelves'
import { QueryBody } from '@/components/QueryBody'
import { Message } from '@/components/StatusViews'
import { useNavigation } from '@/navigation/navigation'
import { type Screen, SCREEN_KINDS } from '@/navigation/screens'
import { usePerson } from '@/queries/queries'
import { creditShelvesOf } from '@/search/searchShelves'
import { COLOURS, FONT_SIZES, SPACE } from '@/theme/tokens'

type PersonPageProps = { person: PersonDetails; leftFrom: string | null }

const PersonPage = ({ person, leftFrom }: PersonPageProps) => {
  const open = useNavigation((state) => state.open)
  const replace = useNavigation((state) => state.replace)
  const [today] = useState(() => localDayOf(new Date()))
  const shelves = creditShelvesOf(person)
  const eyebrow = personEyebrowOf(person)
  const life = lifeLineOf({ profile: person.profile, today })
  return (
    <ScrollView contentContainerStyle={styles.page}>
      <View style={styles.header}>
        {eyebrow !== null && <Text style={styles.line}>{eyebrow}</Text>}
        <Text accessibilityRole="header" style={styles.name}>
          {person.name}
        </Text>
        {life !== null && <Text style={styles.line}>{life}</Text>}
      </View>
      {shelves.length === 0 && <Message message={PERSON_COPY.nothingCredits(person.name)} />}
      <FoundShelves
        shelves={shelves}
        openingKey={leftFrom ?? shelves[0]?.cards[0]?.key ?? null}
        onOpen={(opened) => {
          replace({ kind: SCREEN_KINDS.person, personId: person.id, leftFrom: opened.leftFrom })
          open(opened.screen)
        }}
      />
    </ScrollView>
  )
}

type PersonScreenProps = { screen: Screen<typeof SCREEN_KINDS.person> }

// Someone's page: who they are, then the titles in the libraries they act in, direct, write or produce.
export const PersonScreen = ({ screen: { personId, leftFrom } }: PersonScreenProps) => {
  const person = usePerson(personId)
  return (
    <QueryBody query={person}>
      {person.data !== undefined && <PersonPage person={person.data} leftFrom={leftFrom} />}
    </QueryBody>
  )
}

const styles = StyleSheet.create({
  page: { gap: SPACE.large, paddingVertical: SPACE.edge },
  header: { gap: SPACE.small, paddingHorizontal: SPACE.edge },
  name: { color: COLOURS.bark, fontSize: FONT_SIZES.hero },
  line: { color: COLOURS.lichen, fontSize: FONT_SIZES.body },
})
