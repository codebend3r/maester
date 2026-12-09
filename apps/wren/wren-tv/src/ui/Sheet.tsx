import { type ReactNode } from 'react'
import { Modal, ScrollView, Text, View } from 'react-native'

import { RADIUS, SIZE, SPACE, TYPE } from '@/theme/tvTokens'
import { themedStyles } from '@/theme/wrenTheme'

const useStyles = themedStyles(({ colors }) => ({
  scrim: {
    alignItems: 'center',
    backgroundColor: colors.scrim,
    flex: 1,
    justifyContent: 'center',
  },
  sheet: {
    backgroundColor: colors.raised,
    borderRadius: RADIUS.card,
    gap: SPACE.s3,
    maxHeight: '86%',
    paddingVertical: SPACE.s6,
    width: SIZE.sheetWidth,
  },
  title: { ...TYPE.section, color: colors.text },
  line: { ...TYPE.meta, color: colors.text2 },
  // The scroller reaches the sheet's sides and pads its own content, so a lifted choice keeps its ring.
  head: { gap: SPACE.s1, paddingHorizontal: SPACE.s6 },
  body: { gap: SPACE.s2, paddingHorizontal: SPACE.s6, paddingVertical: SPACE.s1 },
}))

type SheetProps = {
  title: string
  // A quiet line under the title: the song's artists.
  line?: string | null
  isOpen: boolean
  // Back on Android TV and Menu on Apple TV close it, as a press of a choice usually does.
  onClose: () => void
  children: ReactNode
}

/**
 * The TV's sheet: a panel in the middle of the screen over the theme's scrim, holding a song's
 * menu, a list's choices or a form, where the phone raises one from the foot. The remote stays
 * inside it until it closes.
 */
export function Sheet({ title, line = null, isOpen, onClose, children }: SheetProps) {
  const styles = useStyles()
  return (
    <Modal animationType="fade" onRequestClose={onClose} transparent visible={isOpen}>
      <View style={styles.scrim}>
        <View accessibilityViewIsModal style={styles.sheet}>
          <View style={styles.head}>
            <Text accessibilityRole="header" style={styles.title}>
              {title}
            </Text>
            {line !== null && <Text style={styles.line}>{line}</Text>}
          </View>
          <ScrollView contentContainerStyle={styles.body}>{children}</ScrollView>
        </View>
      </View>
    </Modal>
  )
}
