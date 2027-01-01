import { DIRECTORS_COPY } from '@raven/core'
import { Pressable, StyleSheet, View } from 'react-native'

import type { ItemLayoutProps } from '@/layouts/itemKit'
import { Text } from '@/layouts/Text'
import type { HeroDirector } from '@/queries/itemPage'
import { OPACITIES, SIZES } from '@/theme/appTheme'
import { themedStyles } from '@/theme/useTheme'

type TouchDirectorsProps = {
  directors: readonly HeroDirector[]
  onOpen: ItemLayoutProps['onOpen']
}

// Who directed a title, under its name: each name pressed to open that person's page, as a cast card is.
export const TouchDirectors = ({ directors, onOpen }: TouchDirectorsProps) => {
  const styles = useStyles()
  return (
    <View style={styles.row}>
      <Text style={styles.lead}>{DIRECTORS_COPY.lead}</Text>
      {directors.map((director) => (
        <Pressable
          key={director.key}
          accessibilityLabel={DIRECTORS_COPY.person(director.name)}
          accessibilityRole="link"
          hitSlop={SIZES.space1}
          onPress={() => onOpen(director.target)}
          style={({ pressed }) => pressed && styles.pressed}
        >
          <Text style={styles.name}>{director.name}</Text>
        </Pressable>
      ))}
    </View>
  )
}

const useStyles = themedStyles((colours) =>
  StyleSheet.create({
    row: { flexDirection: 'row', flexWrap: 'wrap', columnGap: SIZES.space1 },
    lead: { color: colours.text, fontSize: SIZES.textSm },
    name: {
      color: colours.text,
      fontSize: SIZES.textSm,
      fontWeight: '600',
      textDecorationLine: 'underline',
    },
    pressed: { opacity: OPACITIES.pressed },
  }),
)
