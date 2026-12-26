import { Icon } from '@raven/native'
import type { IconName } from '@raven/ui/iconDrawings'
import { type ComponentRef, type Ref, useRef } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'

import { CountedIcon } from '@/layouts/CountedIcon'
import { useOpenerFocus, useOpeningFocus } from '@/layouts/focus'
import { SERVER_NAME_OPACITY, menuRowLabelOf } from '@/layouts/shelfKit'
import { streamsLabelOf } from '@/layouts/streamingKit'
import { Text } from '@/layouts/Text'
import { isMenuOpen, useSideMenu } from '@/stores/sideMenu'
import { APP_ICONS } from '@/theme/icons'
import { TV_SIZES, tvSize } from '@/theme/tvSizes'
import { themedStyles, useTheme } from '@/theme/useTheme'

// Where the entries that open a screen sit on Home, places no shelf's card shares.
export const MENU_PLACES = {
  settings: 'settings',
  studios: 'studios',
  favourites: 'favourites',
  continueWatching: 'continue-watching',
  binge: 'binge',
  comingSoon: 'coming-soon',
  libraries: 'libraries',
  streams: 'streams',
} as const

// How wide a side menu icon stands.
export const MENU_ICON = TV_SIZES.space5

type RowFocus = { onFocus: () => void; onBlur: () => void }

// What a control of the menu tells it as the remote comes and goes, which opens and folds it.
export const useRowFocus = (): RowFocus => {
  const { settle } = useOpeningFocus()
  const enter = useSideMenu((menu) => menu.enter)
  const leave = useSideMenu((menu) => menu.leave)
  return {
    onFocus: () => {
      enter()
      settle()
    },
    onBlur: leave,
  }
}

type MenuRowProps = {
  label: string
  icon: IconName
  onPress: () => void
  ref?: Ref<ComponentRef<typeof Pressable>>
  // What the row is called aloud, where that says more than its label: "Server: Vhagar".
  spoken?: string
  // A library locked behind the PIN, which wears a lock after its name, as the web's does.
  isLocked?: boolean
  // Whether a press opens a list, which a chevron at the row's end says.
  hasList?: boolean
  // A line in very small type under the label: a pinned library's server, while there are several.
  note?: string | null
  /**
   * How many people are streaming, on a badge at its icon's corner, folded and open alike, and in
   * what the row is called aloud.
   */
  people?: number
}

/**
 * One row of the side menu: its icon and a link the remote moves down, its edge and fill showing
 * focus. Folded, the row is its icon alone, and its label is what it is called aloud; open, a long
 * label is cut to its line, and the row the remote is on shows it whole.
 */
export const MenuRow = ({
  label,
  icon,
  onPress,
  ref,
  spoken = label,
  isLocked = false,
  hasList = false,
  note = null,
  people = 0,
}: MenuRowProps) => {
  const isOpen = useSideMenu(isMenuOpen)
  const rowFocus = useRowFocus()
  const text = useTheme((theme) => theme.palette.text)
  const styles = useStyles()
  return (
    <Pressable
      ref={ref}
      accessibilityLabel={menuRowLabelOf({
        label: streamsLabelOf({ label: spoken, people }),
        isLocked,
      })}
      accessibilityRole="link"
      onPress={onPress}
      style={({ focused }) => [styles.row, focused && styles.focused]}
      {...rowFocus}
    >
      {({ focused }) => (
        <>
          <CountedIcon
            colour={text}
            count={people}
            isFocused={focused}
            name={icon}
            size={MENU_ICON}
          />
          {isOpen && (
            <View style={styles.words}>
              <Text numberOfLines={focused ? undefined : 1} style={styles.label}>
                {label}
              </Text>
              {note !== null && (
                <Text numberOfLines={1} style={[styles.note, !focused && styles.quietNote]}>
                  {note}
                </Text>
              )}
            </View>
          )}
          {isOpen && isLocked && <Icon colour={text} name={APP_ICONS.lock} size={TV_SIZES.text} />}
          {isOpen && hasList && <Icon colour={text} name={APP_ICONS.down} size={TV_SIZES.text} />}
        </>
      )}
    </Pressable>
  )
}

export type OpenerRowProps = Omit<MenuRowProps, 'ref'> & {
  place: (typeof MENU_PLACES)[keyof typeof MENU_PLACES]
}

/**
 * A row that opens a screen and takes the remote's focus back when that screen goes, as a card
 * does for the screen it opened: Android TV restores nothing on its own.
 */
export const OpenerRow = ({ place, onPress, ...row }: OpenerRowProps) => {
  const view = useRef<ComponentRef<typeof Pressable>>(null)
  const { remember } = useOpenerFocus({ place, view })
  return (
    <MenuRow
      {...row}
      ref={view}
      onPress={() => {
        remember()
        onPress()
      }}
    />
  )
}

const useStyles = themedStyles((colours) =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: TV_SIZES.space2,
      minHeight: TV_SIZES.space6,
      borderColor: 'transparent',
      borderRadius: TV_SIZES.radius,
      borderWidth: TV_SIZES.tvFocusRing,
      paddingHorizontal: TV_SIZES.space2,
      paddingVertical: tvSize(2),
    },
    focused: { borderColor: colours.text, backgroundColor: colours.quiet },
    words: { flex: 1 },
    label: { color: colours.text, fontSize: TV_SIZES.text },
    note: { color: colours.muted, fontSize: TV_SIZES.text2xs },
    // On the focused row's own fill it keeps the full colour, to stay readable.
    quietNote: { opacity: SERVER_NAME_OPACITY },
  }),
)
