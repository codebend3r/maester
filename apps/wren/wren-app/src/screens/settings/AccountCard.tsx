import { useRouter } from 'expo-router'
import { Text } from 'react-native'

import { SETTINGS_COPY } from '@raven/wren'
import { AccountDisc, useAccountProfile, useWrenAccount } from '@raven/wren-native'
import { type WrenTheme, themedStyles } from '@/theme/wrenTheme'
import { RADIUS, SIZE, SPACE, TYPE } from '@/theme/wrenTokens'
import { BUTTON_VARIANTS, Button } from '@/ui/Button'
import { Card } from '@/ui/Card'
import { GroupedList } from '@/ui/GroupedList'
import { NAVIGATION_ROW_VARIANTS, NavigationRow } from '@/ui/NavigationRow'
import { LINK_ROUTE } from '@/screens/link/linkRoutes'

const useStyles = themedStyles(({ colors }: WrenTheme) => ({
  card: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: SIZE.rowGap,
    padding: SPACE.s4,
  },
  avatar: {
    alignItems: 'center',
    backgroundColor: colors.accent,
    borderRadius: RADIUS.pill,
    height: SIZE.avatar,
    justifyContent: 'center',
    overflow: 'hidden',
    width: SIZE.avatar,
  },
  initial: { ...TYPE.dialogTitle, color: colors.accentInk },
  who: { flex: 1 },
  name: { ...TYPE.rowStrong, color: colors.text },
}))

/**
 * The account signed in: its picture, else its initial on a red disc, the name it goes by (the
 * username set in raven, else its email), and Sign out, which forgets it and lands on sign-in. A
 * build that opens with no sign-in (the end to end fixture's) has none. Under it, Sign in a TV
 * opens `/link`, which approves the code a TV shows so it signs in as this listener.
 */
export function AccountCard() {
  const styles = useStyles()
  const router = useRouter()
  const signOut = useWrenAccount((state) => state.signOut)
  const { name, initial, avatar } = useAccountProfile()
  return (
    name !== '' && (
      <>
        <Card style={styles.card}>
          <AccountDisc
            avatar={avatar}
            initial={initial}
            initialStyle={styles.initial}
            style={styles.avatar}
          />
          <Text numberOfLines={1} style={[styles.who, styles.name]}>
            {name}
          </Text>
          <Button label={SETTINGS_COPY.signOut} onPress={signOut} variant={BUTTON_VARIANTS.ghost} />
        </Card>
        <GroupedList>
          <NavigationRow
            label={SETTINGS_COPY.signInTv}
            onPress={() => router.push(LINK_ROUTE.path)}
            variant={NAVIGATION_ROW_VARIANTS.settings}
          />
        </GroupedList>
      </>
    )
  )
}
