import { SETTING_ROWS } from '@raven/ui/settings'
import { StyleSheet, Text, View } from 'react-native'

import { isHeldStatus } from '@/account/appState'
import { useAccountSession } from '@/account/session'
import { ActionButton } from '@/components/ActionButton'
import { VEGA_COPY } from '@/copy'
import { useMe } from '@/queries/queries'
import { COLOURS, DISPLAY_FONT, FONT_SIZES, SPACE } from '@/theme/tokens'

/**
 * What an account the server lets no further in sees in place of Raven: why, a way to ask again,
 * and the way out to another account. `App` shows it for a held account alone, and nothing is
 * drawn for any other.
 */
export const HeldAccountScreen = () => {
  const me = useMe()
  const email = useAccountSession((state) => state.session?.email ?? null)
  const signOut = useAccountSession((state) => state.signOut)
  const status = me.data?.status
  if (status === undefined || !isHeldStatus(status)) return null
  const { title, body } = VEGA_COPY.account.held[status]
  return (
    <View style={styles.page}>
      <Text accessibilityRole="header" style={styles.title}>
        {title}
      </Text>
      <Text style={styles.body}>{body}</Text>
      {email !== null && <Text style={styles.body}>{VEGA_COPY.account.signedInAs(email)}</Text>}
      <View style={styles.actions}>
        <ActionButton
          label={VEGA_COPY.account.checkAgain}
          onPress={() => void me.refetch()}
          isDisabled={me.isFetching}
          hasTVPreferredFocus
        />
        <ActionButton label={SETTING_ROWS.signIn.signOut} onPress={signOut} />
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, justifyContent: 'center', gap: SPACE.large, padding: SPACE.edge },
  title: { color: COLOURS.bark, fontFamily: DISPLAY_FONT, fontSize: FONT_SIZES.hero },
  body: { color: COLOURS.bark, fontSize: FONT_SIZES.body, maxWidth: 700 },
  actions: { flexDirection: 'row', gap: SPACE.medium },
})
