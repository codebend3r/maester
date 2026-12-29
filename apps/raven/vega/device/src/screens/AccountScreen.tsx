import type { ReactNode } from 'react'
import { StyleSheet, Text, View } from 'react-native'

import { isHeldStatus } from '@/account/appState'
import { useAccountSession } from '@/account/session'
import { ActionButton } from '@/components/ActionButton'
import { VEGA_COPY } from '@/copy'
import { useMe } from '@/queries/queries'
import { COLOURS, DISPLAY_FONT, FONT_SIZES, SPACE } from '@/theme/tokens'

type AccountPageProps = {
  title: string
  body?: string
  // What else can be done here, before Sign out.
  children?: ReactNode
}

// Who this TV is signed in as, and the way out.
const AccountPage = ({ title, body, children }: AccountPageProps) => {
  const email = useAccountSession((state) => state.session?.email ?? null)
  const signOut = useAccountSession((state) => state.signOut)
  return (
    <View style={styles.page}>
      <Text accessibilityRole="header" style={styles.title}>
        {title}
      </Text>
      {body !== undefined && <Text style={styles.body}>{body}</Text>}
      {email !== null && <Text style={styles.body}>{VEGA_COPY.account.signedInAs(email)}</Text>}
      <View style={styles.actions}>
        {children}
        <ActionButton
          label={VEGA_COPY.account.signOut}
          onPress={signOut}
          // The remote starts on what comes before it, or here where it is alone.
          hasTVPreferredFocus={children === undefined}
        />
      </View>
    </View>
  )
}

export const AccountScreen = () => <AccountPage title={VEGA_COPY.account.title} />

/**
 * What an account the server lets no further in sees in place of Raven: why, a way to ask again,
 * and the way out to another account. `App` shows it for a held account alone, and nothing is
 * drawn for any other.
 */
export const HeldAccountScreen = () => {
  const me = useMe()
  const status = me.data?.status
  return (
    status !== undefined &&
    isHeldStatus(status) && (
      <AccountPage {...VEGA_COPY.account.held[status]}>
        <ActionButton
          label={VEGA_COPY.account.checkAgain}
          onPress={() => void me.refetch()}
          isDisabled={me.isFetching}
          hasTVPreferredFocus
        />
      </AccountPage>
    )
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, justifyContent: 'center', gap: SPACE.large, padding: SPACE.edge },
  title: { color: COLOURS.bark, fontFamily: DISPLAY_FONT, fontSize: FONT_SIZES.hero },
  body: { color: COLOURS.bark, fontSize: FONT_SIZES.body, maxWidth: 700 },
  actions: { flexDirection: 'row', gap: SPACE.medium },
})
