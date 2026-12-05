import { StyleSheet, Text, View } from 'react-native'

import { VEGA_COPY } from '@/copy'
import { COLOURS, FONT_SIZES, SPACE } from '@/theme/tokens'

// What a build that names no server shows until device sign-in lands.
export const SignInScreen = () => (
  <View style={styles.page}>
    <Text style={styles.title}>{VEGA_COPY.signInTitle}</Text>
    <Text style={styles.body}>{VEGA_COPY.signInBody}</Text>
  </View>
)

const styles = StyleSheet.create({
  page: { flex: 1, justifyContent: 'center', gap: SPACE.medium, padding: SPACE.edge },
  title: { color: COLOURS.bark, fontSize: FONT_SIZES.hero },
  body: { color: COLOURS.bark, fontSize: FONT_SIZES.body, maxWidth: 1100 },
})
