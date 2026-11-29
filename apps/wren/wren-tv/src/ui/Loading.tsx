import { KIT_COPY } from '@raven/wren'
import { ActivityIndicator, View } from 'react-native'

import { SIZE, SPACE } from '@/theme/tvTokens'
import { themedStyles, useWrenTheme } from '@/theme/wrenTheme'
import { WrenMark } from '@/ui/WrenLockup'

const useStyles = themedStyles(() => ({
  loading: {
    alignItems: 'center',
    flex: 1,
    gap: SPACE.s4,
    justifyContent: 'center',
    paddingVertical: SPACE.s8,
  },
}))

type LoadingProps = {
  /** What is loading, said aloud; "Loading" when left out. */
  label?: string
}

/**
 * What stands where a list or a page will be while it is read: Wren's mark over a spinner, centred
 * in all the room it is given, so a page's own wait sits dead centre of the screen. The words are
 * for a screen reader alone: Wren never shows loading as plain text.
 */
export function Loading({ label = KIT_COPY.loading }: LoadingProps) {
  const styles = useStyles()
  const { colors } = useWrenTheme()
  return (
    <View
      accessibilityLabel={label}
      accessibilityLiveRegion="polite"
      accessibilityRole="progressbar"
      accessible
      style={styles.loading}
    >
      <WrenMark size={SIZE.loadingMark} />
      <ActivityIndicator color={colors.text2} size="large" />
    </View>
  )
}
