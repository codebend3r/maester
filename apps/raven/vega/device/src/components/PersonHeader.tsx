import { type PersonDetails, lifeLineOf, localDayOf, personEyebrowOf } from '@raven/core'
import { useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'

import { COLOURS, FONT_SIZES, SPACE } from '@/theme/tokens'

type PersonHeaderProps = { person: PersonDetails }

// Who someone is: what they are known for, their name, and when and where they were born.
export const PersonHeader = ({ person }: PersonHeaderProps) => {
  const [today] = useState(() => localDayOf(new Date()))
  const eyebrow = personEyebrowOf(person)
  const life = lifeLineOf({ profile: person.profile, today })
  return (
    <View style={styles.header}>
      {eyebrow !== null && <Text style={styles.line}>{eyebrow}</Text>}
      <Text accessibilityRole="header" style={styles.name}>
        {person.name}
      </Text>
      {life !== null && <Text style={styles.line}>{life}</Text>}
    </View>
  )
}

const styles = StyleSheet.create({
  header: { gap: SPACE.small },
  name: { color: COLOURS.bark, fontSize: FONT_SIZES.hero },
  line: { color: COLOURS.lichen, fontSize: FONT_SIZES.body },
})
