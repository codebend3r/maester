import type { ReactNode } from 'react'
import { Pressable, Text } from 'react-native'

import { type WrenTheme, themedStyles } from '@/theme/wrenTheme'
import { OPACITIES, RADIUS, SIZE, SPACE, TYPE } from '@/theme/wrenTokens'
import { pressedStyleOf } from '@/ui/press'

const useStyles = themedStyles(({ colors }: WrenTheme) => ({
  tile: {
    alignItems: 'center',
    backgroundColor: colors.surface2,
    borderRadius: RADIUS.lg,
    flexBasis: 0,
    flexGrow: 1,
    gap: SPACE.s1,
    justifyContent: 'center',
    minHeight: SIZE.actionTile,
    paddingHorizontal: SPACE.s1,
  },
  waiting: { opacity: OPACITIES.disabled },
  label: { ...TYPE.metaStrong, color: colors.text },
  line: { ...TYPE.small, color: colors.text2 },
}))

type ActionTileProps = {
  glyph: ReactNode
  label: string
  // The quiet line under the label: a size, a count, a name.
  line: string
  // What the tile is called aloud: "Download, 318 MB", "Go to album".
  spoken: string
  onPress: () => void
  // Whether what it acts on is still being read.
  isWaiting?: boolean
}

// One of a sheet's actions as a tile, sharing its row evenly: a drawing, a word and a quiet line.
export function ActionTile({
  glyph,
  label,
  line,
  spoken,
  onPress,
  isWaiting = false,
}: ActionTileProps) {
  const styles = useStyles()
  return (
    <Pressable
      accessibilityLabel={spoken}
      accessibilityRole="button"
      disabled={isWaiting}
      onPress={onPress}
      style={pressedStyleOf({ style: [styles.tile, isWaiting && styles.waiting] })}
    >
      {glyph}
      <Text numberOfLines={1} style={styles.label}>
        {label}
      </Text>
      <Text numberOfLines={1} style={styles.line}>
        {line}
      </Text>
    </Pressable>
  )
}
