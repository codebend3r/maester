import { SUSPENSION } from '@raven/wren'
import { type WrenSession, useWrenSuspension } from '@raven/wren-native'
import { StyleSheet, Text, View } from 'react-native'

import { SPACE, TYPE } from '@/theme/tvTokens'

type SuspensionBannerProps = { session: WrenSession }

/**
 * The red band across the top of every screen while the signed-in account is suspended, as the
 * other Wrens lay theirs. A remote has no mail app to open, so the address the server names is
 * read as text, and nothing here takes the focus.
 */
export function SuspensionBanner({ session }: SuspensionBannerProps) {
  const { isSuspended, contact } = useWrenSuspension({ session })
  return (
    isSuspended && (
      <View
        accessibilityLabel={contact.sentence}
        accessibilityRole="alert"
        focusable={false}
        style={styles.banner}
      >
        <Text style={styles.notice}>{contact.sentence}</Text>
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
    paddingVertical: SPACE.s2,
    paddingHorizontal: SPACE.gutter,
    backgroundColor: SUSPENSION.fill,
  },
  notice: { ...TYPE.meta, color: SUSPENSION.ink, textAlign: 'center' },
})
