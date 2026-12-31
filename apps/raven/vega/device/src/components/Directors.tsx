import { CREDIT_JOBS, type Credit, DIRECTORS_COPY, peopleInJob } from '@raven/core'
import { Pressable, StyleSheet, Text, View } from 'react-native'

import { useNavigation } from '@/navigation/navigation'
import { SCREEN_KINDS } from '@/navigation/screens'
import type { DirectedScreen } from '@/navigation/useOpeningDirector'
import { COLOURS, FONT_SIZES, RADII, SPACE } from '@/theme/tokens'

type DirectorsProps = {
  credits: readonly Credit[]
  // The page they stand on, which Back returns to.
  screen: DirectedScreen
  // The one the remote opens on, back from their page; null when it opens elsewhere.
  opening: number | null
}

// Who directed a title, each name opening that person's page; nothing where none is credited.
export const Directors = ({ credits, screen, opening }: DirectorsProps) => {
  const open = useNavigation((state) => state.open)
  const replace = useNavigation((state) => state.replace)
  const directors = peopleInJob({ credits, job: CREDIT_JOBS.director })
  return (
    directors.length > 0 && (
      <View style={styles.row}>
        <Text style={styles.lead}>{DIRECTORS_COPY.lead}</Text>
        {directors.map(({ personId, name, department }) => (
          <Pressable
            key={personId}
            accessibilityLabel={DIRECTORS_COPY.person(name)}
            accessibilityRole="link"
            hasTVPreferredFocus={personId === opening}
            onPress={() => {
              replace({ ...screen, director: personId })
              open({ kind: SCREEN_KINDS.person, personId, department, leftFrom: null })
            }}
            style={({ focused }) => [styles.link, focused && styles.focused]}
          >
            <Text style={styles.name}>{name}</Text>
          </Pressable>
        ))}
      </View>
    )
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: SPACE.small },
  lead: { color: COLOURS.lichen, fontSize: FONT_SIZES.body },
  link: {
    paddingVertical: SPACE.small,
    paddingHorizontal: SPACE.medium,
    borderRadius: RADII.card,
    backgroundColor: COLOURS.moss,
  },
  focused: { backgroundColor: COLOURS.leaf },
  name: { color: COLOURS.onLeaf, fontSize: FONT_SIZES.body },
})
