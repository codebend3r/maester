import { IGNORED } from '@raven/native/headless'
import { SUSPENSION, SUSPENSION_COPY } from '@raven/wren'
import { type WrenSession, useWrenSuspension } from '@raven/wren-native'
import { Linking, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { sidesClearOf } from '@/shell/pageInsets'
import { FONTS, SPACE, TYPE } from '@/theme/wrenTokens'

type SuspensionBannerProps = { session: WrenSession }

/**
 * The red band over the top of every screen while the signed-in account is suspended, below
 * the status bar, as Wren on the web and on TV lay theirs: it says so, and a press on the
 * address the server names opens it in the mail app.
 */
export function SuspensionBanner({ session }: SuspensionBannerProps) {
  const { isSuspended, contact } = useWrenSuspension({ session })
  const safe = useSafeAreaInsets()
  const edges = {
    paddingTop: safe.top + SPACE.s2,
    ...sidesClearOf({ safe, least: SPACE.s4 }),
  }
  return (
    isSuspended && (
      <View
        accessibilityLabel={contact.sentence}
        accessibilityRole="alert"
        style={[styles.banner, edges]}
      >
        <Text style={styles.notice}>
          {SUSPENSION_COPY.lead} {SUSPENSION_COPY.ask}{' '}
          <Text
            accessibilityRole="link"
            onPress={() => Linking.openURL(contact.mailto).catch(IGNORED)}
            style={styles.contact}
          >
            {contact.contact}
          </Text>{' '}
          {SUSPENSION_COPY.askEnd}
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
    paddingBottom: SPACE.s2,
    backgroundColor: SUSPENSION.fill,
  },
  notice: { ...TYPE.meta, color: SUSPENSION.ink, textAlign: 'center' },
  contact: { fontFamily: FONTS.bodySemiBold, textDecorationLine: 'underline' },
})
