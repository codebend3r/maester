import { SETTINGS_COPY } from '@raven/wren'
import { Text, View } from 'react-native'
import { AccountDisc, useAccountProfile, useWrenAccount } from '@raven/wren-native'

import { RADIUS, SIZE, SPACE, TYPE } from '@/theme/tvTokens'
import { themedStyles } from '@/theme/wrenTheme'
import { FocusButton } from '@/ui/FocusButton'

const useStyles = themedStyles(({ colors }) => ({
  card: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: RADIUS.card,
    flexDirection: 'row',
    gap: SPACE.s3,
    padding: SPACE.s3,
  },
  avatar: {
    alignItems: 'center',
    backgroundColor: colors.accent,
    borderRadius: RADIUS.pill,
    height: SIZE.button,
    justifyContent: 'center',
    overflow: 'hidden',
    width: SIZE.button,
  },
  initial: { ...TYPE.cardTitle, color: colors.accentInk },
  name: { ...TYPE.row, color: colors.text, flex: 1 },
}))

/**
 * The account signed in: its picture, else its initial on a red disc, the name it goes by (the
 * username set in raven, else its email), and Sign out, which forgets it and lands on sign-in. The
 * TV only shows the profile; it is changed in raven on a phone, a tablet or the web. A build that
 * opens with no sign-in (the end to end fixture's) has none.
 */
export function AccountGroup() {
  const styles = useStyles()
  const signOut = useWrenAccount((state) => state.signOut)
  const { name, initial, avatar } = useAccountProfile()
  return (
    name !== '' && (
      <View style={styles.card}>
        <AccountDisc
          avatar={avatar}
          initial={initial}
          initialStyle={styles.initial}
          style={styles.avatar}
        />
        <Text numberOfLines={1} style={styles.name}>
          {name}
        </Text>
        <FocusButton label={SETTINGS_COPY.signOut} onPress={signOut} text={SETTINGS_COPY.signOut} />
      </View>
    )
  )
}
