import { SUSPENSION_NOTICE } from '@raven/core'
import { IGNORED } from '@raven/native/headless'
import { useSuspension } from '@raven/ui/headless'
import { Linking, StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { useAccountSession } from '@/account/session'
import { Text } from '@/layouts/Text'
import type { AppQueries } from '@/queries/useAppQueries'
import { SIZES, SUSPENSION_COLOURS } from '@/theme/appTheme'

type SuspensionBannerProps = { session: AppQueries }

/**
 * The red band over the top of every screen while the signed-in account is suspended, below
 * the status bar: it says so and the address the server names to email. A finger opens the address in the mail
 * app; a remote has nothing to focus here, and reads it as text.
 */
export const SuspensionBanner = ({ session }: SuspensionBannerProps) => {
  const userId = useAccountSession((state) => state.session?.userId ?? null)
  const { isSuspended, contact } = useSuspension({ queries: session.queries, userId })
  const { top } = useSafeAreaInsets()
  return (
    isSuspended && (
      <View
        style={[styles.banner, { paddingTop: top + SIZES.space1 }]}
        accessibilityRole="alert"
        accessibilityLabel={contact.sentence}
        pointerEvents="box-none"
      >
        <Text style={styles.notice}>
          {SUSPENSION_NOTICE.lead} {SUSPENSION_NOTICE.ask}{' '}
          <Text
            style={styles.contact}
            accessibilityRole="link"
            onPress={() => Linking.openURL(contact.mailto).catch(IGNORED)}
          >
            {contact.contact}
          </Text>{' '}
          {SUSPENSION_NOTICE.askEnd}
        </Text>
      </View>
    )
  )
}

const styles = StyleSheet.create({
  banner: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 10,
    paddingBottom: SIZES.space1,
    paddingHorizontal: SIZES.space3,
    backgroundColor: SUSPENSION_COLOURS.fill,
  },
  notice: {
    color: SUSPENSION_COLOURS.ink,
    fontSize: SIZES.textSm,
    textAlign: 'center',
  },
  contact: { fontWeight: '600', textDecorationLine: 'underline' },
})
