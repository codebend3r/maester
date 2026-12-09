import { WREN_ICONS } from '@raven/wren'
import { Pressable, type StyleProp, Text, View, type ViewStyle } from 'react-native'

import { type WrenTheme, themedStyles, useWrenTheme } from '@/theme/wrenTheme'
import { SIZE, SPACE, TYPE } from '@/theme/wrenTokens'
import { pressedStyleOf } from '@/ui/press'
import { UNSEEN } from '@/ui/Unseen'
import { WrenIcon } from '@/ui/WrenIcon'

const useStyles = themedStyles(({ colors }: WrenTheme) => ({
  row: { alignItems: 'center', flexDirection: 'row', gap: SPACE.s3, minHeight: SIZE.navRow },
  name: { ...TYPE.rowTitle, color: colors.text, flex: 1 },
}))

type CheckRowProps = {
  label: string
  isPicked: boolean
  onPress: () => void
  // What the list it stands in adds to the row, as a line between its rows.
  style?: StyleProp<ViewStyle>
}

// One choice of a radio group drawn as rows: its name, and a check on the one picked.
export function CheckRow({ label, isPicked, onPress, style }: CheckRowProps) {
  const styles = useStyles()
  const { colors } = useWrenTheme()
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="radio"
      accessibilityState={{ checked: isPicked }}
      onPress={onPress}
      style={pressedStyleOf({ style: [styles.row, style] })}
    >
      <Text numberOfLines={1} style={styles.name}>
        {label}
      </Text>
      {/* Drawn on every row, so no row changes when it is picked; seen on the picked one alone. */}
      <View style={!isPicked && UNSEEN}>
        <WrenIcon color={colors.accentText} name={WREN_ICONS.check} size={SIZE.smallIcon} />
      </View>
    </Pressable>
  )
}
