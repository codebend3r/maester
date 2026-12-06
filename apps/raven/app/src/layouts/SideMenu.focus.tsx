import { REQUESTS_COPY } from '@raven/core'
import type { IconName } from '@raven/ui/iconDrawings'
import { useRouter } from 'expo-router'
import { type ComponentRef, type Ref, useRef } from 'react'
import { Pressable, ScrollView, StyleSheet, View } from 'react-native'

import { Text, TEXT_VARIANTS } from '@/layouts/Text'
import { FAVOURITES_ENTRY, LIBRARIES_ENTRY, SERVER_SWITCHER_COPY } from '@/layouts/copy'
import { useOpenerFocus, useOpeningFocus } from '@/layouts/focus'
import { Icon } from '@raven/native'
import { hasSeveralServers } from '@raven/native/headless'
import { PickerList, usePickerList } from '@/layouts/Picker.focus'
import {
  MENU_FOOT,
  PINNED_HEADING,
  SEARCH_EVERY_LIBRARY,
  SETTINGS_ENTRY,
  type MenuLibrary,
  type ShelvesProps,
  menuRowLabelOf,
} from '@/layouts/shelfKit'
import { BINGE_COPY } from '@/queries/bingeCards'
import { CONTINUE_WATCHING } from '@/queries/homeShelves'
import { APP_ROUTES } from '@/routes'
import { useActiveServer } from '@/stores/activeServer'
import { useAppPrefs, useThemeChoice } from '@/stores/appPrefs'
import { useDeviceTone } from '@/stores/deviceTone'
import { isMenuOpen, useSideMenu } from '@/stores/sideMenu'
import { TV_SIZES } from '@/theme/tvSizes'
import { themePickOf, themedStyles, useTheme } from '@/theme/useTheme'
import { APP_ICONS } from '@/theme/icons'

// Where the entries that open a screen sit on Home, places no shelf's card shares.
const MENU_PLACES = {
  settings: 'settings',
  favourites: 'favourites',
  continueWatching: 'continue-watching',
  binge: 'binge',
  comingSoon: 'coming-soon',
  libraries: 'libraries',
} as const

// How wide a side menu icon stands: the size of the menu's own type, larger.
const MENU_ICON = TV_SIZES.textXl

// How wide the menu stands open.
const OPEN_WIDTH = TV_SIZES.space8 * 5

// How wide it stands folded: an icon inside its row's padding and ring, inside the menu's padding.
const FOLDED_WIDTH = MENU_ICON + 2 * (TV_SIZES.space3 + TV_SIZES.space2 + TV_SIZES.tvFocusRing)

// Lines a label may take while the remote is elsewhere; the one it is on shows whole.
const LABEL_LINES = 2

/**
 * How much room the menu keeps beside the page: its open width while pinned, else its folded
 * width, since a folded menu opens over the page rather than pushing it along.
 */
export const useSideMenuRoom = (): number =>
  useSideMenu((menu) => (menu.isPinned ? OPEN_WIDTH : FOLDED_WIDTH))

type MenuRowProps = {
  label: string
  icon: IconName
  onPress: () => void
  ref?: Ref<ComponentRef<typeof Pressable>>
  // A library locked behind the PIN, which wears a lock after its name, as the web's does.
  isLocked?: boolean
  // A line in very small type under the label: a pinned library's server, while there are several.
  note?: string | null
}

/**
 * One row of the side menu: its icon and a link the remote moves down, its edge and fill showing
 * focus. Folded, the row is its icon alone, and its label is what it is called aloud; open, a long
 * label takes a second line, and the row the remote is on shows its label whole.
 */
const MenuRow = ({ label, icon, onPress, ref, isLocked = false, note = null }: MenuRowProps) => {
  const { settle } = useOpeningFocus()
  const isOpen = useSideMenu(isMenuOpen)
  const enter = useSideMenu((menu) => menu.enter)
  const leave = useSideMenu((menu) => menu.leave)
  const text = useTheme((theme) => theme.palette.text)
  const styles = useStyles()
  return (
    <Pressable
      ref={ref}
      accessibilityLabel={menuRowLabelOf({ label, isLocked })}
      accessibilityRole="link"
      onBlur={leave}
      onFocus={() => {
        enter()
        settle()
      }}
      onPress={onPress}
      style={({ focused }) => [styles.row, focused && styles.focused]}
    >
      {({ focused }) => (
        <>
          <Icon colour={text} isFocused={focused} name={icon} size={MENU_ICON} />
          {isOpen && (
            <View style={styles.words}>
              <Text numberOfLines={focused ? undefined : LABEL_LINES} style={styles.label}>
                {label}
              </Text>
              {note !== null && (
                <Text numberOfLines={1} style={styles.note}>
                  {note}
                </Text>
              )}
            </View>
          )}
          {isOpen && isLocked && <Icon colour={text} name={APP_ICONS.lock} size={TV_SIZES.text} />}
        </>
      )}
    </Pressable>
  )
}

type OpenerRowProps = Omit<MenuRowProps, 'ref'> & {
  place: (typeof MENU_PLACES)[keyof typeof MENU_PLACES]
}

/**
 * A row that opens a screen and takes the remote's focus back when that screen goes, as a card
 * does for the screen it opened: Android TV restores nothing on its own.
 */
const OpenerRow = ({ place, onPress, ...row }: OpenerRowProps) => {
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

/**
 * The theme, as the web's picker at the foot of its side menu: the row names the theme worn and
 * opens the TV's picker list over the screen, focus on that theme. Picking one wears it at once
 * and keeps it on this device, as Settings' choice does; while Raven matches the device, as the
 * theme for the scheme the TV is in.
 */
const ThemeChoice = () => {
  const choice = useThemeChoice()
  const tone = useDeviceTone((device) => device.tone)
  const change = useAppPrefs((prefs) => prefs.change)
  const pick = themePickOf({ choice, tone, change })
  const { open, label, list } = usePickerList(pick)
  return (
    <>
      <MenuRow icon={APP_ICONS.sun} label={label} onPress={open} />
      <PickerList {...list} />
    </>
  )
}

/**
 * The server in use, as the web's switcher at the head of its side menu: the row names it and
 * opens the TV's picker list over the screen, focus on that server. Picking another switches to
 * it, and Home, which this menu stands on, opens for it. Shown only while the account keeps
 * several servers.
 */
const ServerChoice = () => {
  const servers = useActiveServer((state) => state.servers)
  const activeId = useActiveServer((state) => state.activeId)
  const activate = useActiveServer((state) => state.activate)
  const { open, label, list } = usePickerList({
    label: SERVER_SWITCHER_COPY.server,
    options: servers.map(({ id, name }) => ({ key: id, label: name })),
    value: activeId,
    onChoose: activate,
  })
  return (
    hasSeveralServers({ servers }) && (
      <>
        <MenuRow icon={APP_ICONS.globe} label={label} onPress={open} />
        <PickerList {...list} />
      </>
    )
  )
}

type SideMenuProps = Pick<ShelvesProps, 'onSearch' | 'onSettings' | 'onOpenPinned' | 'libraries'>

/**
 * The side menu, as the web's: the server in use while there are several, the search, Continue watching, Binge, Coming soon, Favourites and every library, then the
 * pinned libraries of every server under their heading, each with its icon and, while there are several, its server's name, and at the foot Settings, the theme and the toggle
 * that pins the menu open, kept on this device. It is folded to its icons until the remote moves into it, when it opens over
 * the page, labels and all, and folds again as the remote leaves; pinned, it stays open beside
 * the page. It is the left column of Home on a TV, the remote's way to every library, drawn over
 * the page: the page keeps `useSideMenuRoom` for it.
 */
export const SideMenu = ({ libraries, onSearch, onSettings, onOpenPinned }: SideMenuProps) => {
  const isOpen = useSideMenu(isMenuOpen)
  const isPinned = useSideMenu((menu) => menu.isPinned)
  const toggle = useSideMenu((menu) => menu.toggle)
  const router = useRouter()
  const styles = useStyles()
  return (
    <ScrollView
      contentContainerStyle={styles.content}
      style={[styles.menu, !isOpen && styles.folded]}
    >
      <ServerChoice />
      <MenuRow icon={APP_ICONS.search} label={SEARCH_EVERY_LIBRARY.text} onPress={onSearch} />
      <OpenerRow
        icon={APP_ICONS.continue}
        label={CONTINUE_WATCHING}
        onPress={() => router.push(APP_ROUTES.continueWatching)}
        place={MENU_PLACES.continueWatching}
      />
      <OpenerRow
        icon={APP_ICONS.popcorn}
        label={BINGE_COPY.title}
        onPress={() => router.push(APP_ROUTES.binge)}
        place={MENU_PLACES.binge}
      />
      <OpenerRow
        icon={APP_ICONS.calendar}
        label={REQUESTS_COPY.title}
        onPress={() => router.push(APP_ROUTES.comingSoon)}
        place={MENU_PLACES.comingSoon}
      />
      <OpenerRow
        icon={APP_ICONS.heart}
        label={FAVOURITES_ENTRY.label}
        onPress={() => router.push(APP_ROUTES.favourites)}
        place={MENU_PLACES.favourites}
      />
      <OpenerRow
        icon={APP_ICONS.libraries}
        label={LIBRARIES_ENTRY.label}
        onPress={() => router.push(APP_ROUTES.libraries)}
        place={MENU_PLACES.libraries}
      />
      {libraries.length > 0 && isOpen && (
        <Text variant={TEXT_VARIANTS.display} accessibilityRole="header" style={styles.heading}>
          {PINNED_HEADING}
        </Text>
      )}
      {libraries.map((library: MenuLibrary) => (
        <MenuRow
          key={library.key}
          icon={library.icon}
          isLocked={library.isLocked}
          label={library.name}
          note={library.serverName}
          onPress={() => onOpenPinned(library)}
        />
      ))}
      <OpenerRow
        icon={APP_ICONS.settings}
        label={SETTINGS_ENTRY.label}
        onPress={onSettings}
        place={MENU_PLACES.settings}
      />
      <ThemeChoice />
      <MenuRow
        icon={APP_ICONS.sidebar}
        label={isPinned ? MENU_FOOT.unpin : MENU_FOOT.pin}
        onPress={toggle}
      />
    </ScrollView>
  )
}

const useStyles = themedStyles((colours) =>
  StyleSheet.create({
    // Over the page's left edge, which keeps `useSideMenuRoom` free for it.
    menu: {
      position: 'absolute',
      top: 0,
      bottom: 0,
      left: 0,
      zIndex: 1,
      elevation: 1,
      width: OPEN_WIDTH,
      backgroundColor: colours.raised,
    },
    folded: { width: FOLDED_WIDTH },
    content: {
      gap: TV_SIZES.space1,
      paddingHorizontal: TV_SIZES.space3,
      paddingVertical: TV_SIZES.space6,
    },
    heading: {
      color: colours.muted,
      fontSize: TV_SIZES.textSm,
      fontWeight: '600',
      paddingHorizontal: TV_SIZES.space2,
      paddingTop: TV_SIZES.space4,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: TV_SIZES.space2,
      borderColor: 'transparent',
      borderRadius: TV_SIZES.radius,
      borderWidth: TV_SIZES.tvFocusRing,
      paddingHorizontal: TV_SIZES.space2,
      paddingVertical: TV_SIZES.space1,
    },
    focused: { borderColor: colours.text, backgroundColor: colours.quiet },
    words: { flexShrink: 1 },
    label: { color: colours.text, fontSize: TV_SIZES.textLg, fontWeight: '600' },
    note: { color: colours.muted, fontSize: TV_SIZES.textXs },
  }),
)
