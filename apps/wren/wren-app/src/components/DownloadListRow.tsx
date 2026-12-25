import type { ReactNode } from 'react'
import { Pressable, Text, View } from 'react-native'

import { type WrenTheme, themedStyles } from '@/theme/wrenTheme'
import { SIZE, SPACE, TYPE } from '@/theme/wrenTokens'
import { pressedStyleOf } from '@/ui/press'

const useStyles = themedStyles(({ colors }: WrenTheme) => ({
  row: {
    alignItems: 'center',
    borderBottomColor: colors.line,
    borderBottomWidth: SIZE.hairline,
    flexDirection: 'row',
    gap: SIZE.rowGap,
    minHeight: SIZE.row,
    paddingVertical: SPACE.s2,
  },
  text: { flex: 1 },
  title: { ...TYPE.rowTitle, color: colors.text },
  line: { ...TYPE.meta, color: colors.text2 },
}))

type DownloadListRowProps = {
  // What stands before the words: a cover, or a mark of how far a song has come.
  lead: ReactNode
  title: string
  line: string
  // What stands at the row's end: a size, or a song's state.
  trailing: ReactNode
  // What the row is called aloud.
  spoken: string
  onPress: () => void
}

// A row of Library's Downloads, a song still to land or an album or a playlist on the device.
export function DownloadListRow({
  lead,
  title,
  line,
  trailing,
  spoken,
  onPress,
}: DownloadListRowProps) {
  const styles = useStyles()
  return (
    <Pressable
      accessibilityLabel={spoken}
      accessibilityRole="button"
      onPress={onPress}
      style={pressedStyleOf({ style: styles.row })}
    >
      {lead}
      <View style={styles.text}>
        <Text numberOfLines={1} style={styles.title}>
          {title}
        </Text>
        <Text numberOfLines={1} style={styles.line}>
          {line}
        </Text>
      </View>
      {trailing}
    </Pressable>
  )
}
