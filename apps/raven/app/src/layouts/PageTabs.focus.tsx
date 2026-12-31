import { type ComponentRef, useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'

import { FocusBand } from '@/layouts/FocusBand'
import { Text } from '@/layouts/Text'
import type { GridPage } from '@/layouts/gridKit'
import { useOpeningTab } from '@/layouts/useOpeningTab'
import { TV_SIZES, tvSize } from '@/theme/tvSizes'
import { themedStyles } from '@/theme/useTheme'

type PageTabsProps = {
  pages: readonly GridPage[]
  // Whether the open page has no card for the remote to start on, so its tab takes it.
  isEmpty: boolean
}

/**
 * A library's pages on a TV: each by its name with how many it holds, the open one underlined. Up
 * from the cards lands on the open one, and none moves as another opens.
 */
export const PageTabs = ({ pages, isEmpty }: PageTabsProps) => {
  const styles = useStyles()
  const [open, setOpen] = useState<ComponentRef<typeof Pressable> | null>(null)
  useOpeningTab({ tab: open, isEmpty })
  return (
    <FocusBand landing={open}>
      <View accessibilityRole="tablist" style={styles.tabs}>
        {pages.map(({ key, name, label, count, isOn, onPress }) => (
          <Pressable
            key={key}
            ref={isOn ? setOpen : undefined}
            accessibilityLabel={label}
            accessibilityRole="button"
            accessibilityState={{ selected: isOn }}
            onPress={onPress}
            style={({ focused }) => [styles.tab, focused && styles.focused]}
          >
            {({ focused }) => (
              <>
                <Text
                  style={[styles.name, isOn && styles.openName, focused && styles.focusedWords]}
                >
                  {name}
                </Text>
                {count !== null && (
                  <Text style={[styles.count, focused && styles.focusedWords]}>{count}</Text>
                )}
                {isOn && !focused && <View style={styles.underline} />}
              </>
            )}
          </Pressable>
        ))}
      </View>
    </FocusBand>
  )
}

const TAB_EDGE = TV_SIZES.space2

const useStyles = themedStyles((colours) =>
  StyleSheet.create({
    // Out by a tab's own padding, so the first name lines up with the cards under it.
    tabs: { flexDirection: 'row', gap: TV_SIZES.space3, left: -TAB_EDGE },
    tab: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: TV_SIZES.space1,
      minHeight: tvSize(56),
      paddingHorizontal: TAB_EDGE,
      borderRadius: TV_SIZES.radius,
    },
    focused: { backgroundColor: colours.text },
    name: { color: colours.muted, fontSize: tvSize(28) },
    openName: { color: colours.text, fontWeight: '600' },
    count: { color: colours.muted, fontSize: tvSize(22), fontVariant: ['tabular-nums'] },
    focusedWords: { color: colours.ground },
    underline: {
      position: 'absolute',
      left: TAB_EDGE,
      right: TAB_EDGE,
      bottom: 0,
      height: tvSize(4),
      borderRadius: TV_SIZES.radiusPill,
      backgroundColor: colours.accent,
    },
  }),
)
