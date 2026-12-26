import { Icon } from '@raven/native'
import type { IconName } from '@raven/ui/iconDrawings'
import { usePathname } from 'expo-router'
import { type ComponentRef, type Ref, useEffect, useMemo, useState } from 'react'
import {
  Animated,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { useOwnerId } from '@/account/useOwnerId'
import { CountedIcon } from '@/layouts/CountedIcon'
import { ServerRows } from '@/layouts/ServerRows.touch'
import {
  PINNED_HEADING,
  SERVER_NAME_OPACITY,
  SETTINGS_ENTRY,
  menuRowLabelOf,
} from '@/layouts/shelfKit'
import { SCRIM_OPACITY, SWIPE_START, slide } from '@/layouts/slide'
import { streamsLabelOf } from '@/layouts/streamingKit'
import { Text, TEXT_VARIANTS } from '@/layouts/Text'
import { useMenuGo } from '@/layouts/useMenuGo'
import {
  MENU_EDGE_WIDTH,
  TOUCH_NAV_COPY,
  hasEdgeSwipe,
  isClosedBy,
  isOpenedBy,
  isFullScreenPath,
  menuWidthOf,
} from '@/layouts/touchMenuKit'
import { openPinned, usePinnedLibraries } from '@/queries/pinnedLibraries'
import type { AppQueries } from '@/queries/useAppQueries'
import { usePeopleStreaming } from '@/queries/usePeopleStreaming'
import { APP_ROUTES, type Href } from '@/routes'
import { useReduceMotion } from '@/stores/reduceMotion'
import { useTouchMenu } from '@/stores/touchMenu'
import { OPACITIES, SIZES } from '@/theme/appTheme'
import { themedStyles, useTheme } from '@/theme/useTheme'
import { APP_ICONS } from '@/theme/icons'

type MenuEntryProps = {
  icon: IconName
  label: string
  onPress: () => void
  ref?: Ref<ComponentRef<typeof Pressable>>
  // A library locked behind the PIN, which wears a lock after its name, as the web's does.
  isLocked?: boolean
  // A line in very small type under the name: a pinned library's server, while there are several.
  note?: string | null
  // How many people are streaming, on a badge at its icon's corner and in what it is called aloud.
  people?: number
}

// One row of the menu: its icon and its name, a finger tall.
const MenuEntry = ({
  icon,
  label,
  onPress,
  ref,
  isLocked = false,
  note = null,
  people = 0,
}: MenuEntryProps) => {
  const styles = useStyles()
  const text = useTheme((theme) => theme.palette.text)
  return (
    <Pressable
      ref={ref}
      accessibilityLabel={menuRowLabelOf({ label: streamsLabelOf({ label, people }), isLocked })}
      accessibilityRole="link"
      onPress={onPress}
      style={({ pressed }) => [styles.entry, pressed && styles.pressed]}
    >
      <CountedIcon colour={text} count={people} name={icon} size={SIZES.textXl} />
      <View style={styles.words}>
        <Text numberOfLines={1} style={styles.entryLabel}>
          {label}
        </Text>
        {note !== null && (
          <Text numberOfLines={1} style={styles.note}>
            {note}
          </Text>
        )}
      </View>
      {isLocked && <Icon colour={text} name={APP_ICONS.lock} size={SIZES.text} />}
    </Pressable>
  )
}

type StreamsEntryProps = { session: AppQueries; onPress: () => void }

// Streams, its icon wearing how many people are streaming.
const StreamsEntry = ({ session, onPress }: StreamsEntryProps) => {
  const people = usePeopleStreaming({ session })
  return (
    <MenuEntry
      icon={APP_ICONS.playback}
      label={TOUCH_NAV_COPY.streams}
      onPress={onPress}
      people={people}
    />
  )
}

type MenuContentProps = { session: AppQueries }

/**
 * What the menu holds, in the web's side menu's order: the servers while there are several, Home,
 * Studios, Continue watching, Binge, Coming soon, Favourites, Downloads (which opens with the
 * server out of reach), Libraries and the owner's Streams, the pinned libraries of every server
 * under their heading, each with its server's name while there are several, a rule, then Settings.
 * Choosing an entry shuts the menu and goes there.
 */
const MenuContent = ({ session }: MenuContentProps) => {
  const goTo = useMenuGo()
  const close = useTouchMenu((menu) => menu.close)
  const insets = useSafeAreaInsets()
  const styles = useStyles()
  const pinned = usePinnedLibraries({ queries: session.queries })
  const isOwner = useOwnerId(session) !== null
  const go = (href: Href) => {
    close()
    goTo(href)
  }
  return (
    <ScrollView
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + SIZES.space3, paddingBottom: insets.bottom + SIZES.space5 },
      ]}
      keyboardShouldPersistTaps="handled"
    >
      <ServerRows onChosen={() => go({ pathname: APP_ROUTES.home, params: {} })} />
      <MenuEntry
        icon={APP_ICONS.home}
        label={TOUCH_NAV_COPY.home}
        onPress={() => go({ pathname: APP_ROUTES.home, params: {} })}
      />
      <MenuEntry
        icon={APP_ICONS.studio}
        label={TOUCH_NAV_COPY.studios}
        onPress={() => go({ pathname: APP_ROUTES.studios, params: {} })}
      />
      <MenuEntry
        icon={APP_ICONS.continue}
        label={TOUCH_NAV_COPY.continueWatching}
        onPress={() => go({ pathname: APP_ROUTES.continueWatching, params: {} })}
      />
      <MenuEntry
        icon={APP_ICONS.popcorn}
        label={TOUCH_NAV_COPY.binge}
        onPress={() => go({ pathname: APP_ROUTES.binge, params: {} })}
      />
      <MenuEntry
        icon={APP_ICONS.calendar}
        label={TOUCH_NAV_COPY.comingSoon}
        onPress={() => go({ pathname: APP_ROUTES.comingSoon, params: {} })}
      />
      <MenuEntry
        icon={APP_ICONS.heart}
        label={TOUCH_NAV_COPY.favourites}
        onPress={() => go({ pathname: APP_ROUTES.favourites, params: {} })}
      />
      <MenuEntry
        icon={APP_ICONS.download}
        label={TOUCH_NAV_COPY.downloads}
        onPress={() => go({ pathname: APP_ROUTES.downloads, params: {} })}
      />
      <MenuEntry
        icon={APP_ICONS.libraries}
        label={TOUCH_NAV_COPY.libraries}
        onPress={() => go({ pathname: APP_ROUTES.libraries, params: {} })}
      />
      {isOwner && (
        <StreamsEntry
          onPress={() => go({ pathname: APP_ROUTES.streams, params: {} })}
          session={session}
        />
      )}
      {pinned.length > 0 && (
        <Text variant={TEXT_VARIANTS.display} accessibilityRole="header" style={styles.heading}>
          {PINNED_HEADING}
        </Text>
      )}
      {pinned.map((library) => (
        <MenuEntry
          key={library.key}
          icon={library.icon}
          isLocked={library.isLocked}
          label={library.name}
          note={library.serverName}
          onPress={() => openPinned({ library, go })}
        />
      ))}
      <View accessibilityElementsHidden importantForAccessibility="no" style={styles.divider} />
      <MenuEntry
        icon={APP_ICONS.settings}
        label={SETTINGS_ENTRY.label}
        onPress={() => go({ pathname: APP_ROUTES.settings, params: {} })}
      />
    </ScrollView>
  )
}

type DrawerProps = { session: AppQueries }

/**
 * The menu slid out over the page: a dimmed scrim that shuts it when pressed, and the panel,
 * which a swipe back shuts too. It is drawn only while open or sliding; shut, nothing of it is
 * in the way of the page.
 */
const Drawer = ({ session }: DrawerProps) => {
  const window = useWindowDimensions()
  const width = menuWidthOf(window.width)
  const isOpen = useTouchMenu((menu) => menu.isOpen)
  const close = useTouchMenu((menu) => menu.close)
  const isReduced = useReduceMotion((motion) => motion.isReduced)
  const [progress] = useState(() => new Animated.Value(0))
  const [isDrawn, setDrawn] = useState(false)
  const scrimStyles = useStyles({ isOverPicture: true })
  const styles = useStyles()

  // Opening draws the panel in this render, so the slide has it to move.
  if (isOpen && !isDrawn) setDrawn(true)

  useEffect(() => {
    // Open, but not drawn yet: the slide starts once the panel is there to move.
    if (isOpen && !isDrawn) return
    slide({ progress, to: isOpen ? 1 : 0, isReduced, onShut: () => setDrawn(false) })
  }, [isOpen, isDrawn, isReduced, progress])

  const swipeBack = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, { dx, dy }) =>
          dx < -SWIPE_START && Math.abs(dx) > Math.abs(dy),
        onPanResponderRelease: (_, { dx, vx }) => {
          if (isClosedBy({ dx, vx })) close()
        },
      }),
    [close],
  )

  return (
    isDrawn && (
      <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            scrimStyles.scrim,
            {
              opacity: progress.interpolate({
                inputRange: [0, 1],
                outputRange: [0, SCRIM_OPACITY],
              }),
            },
          ]}
        >
          <Pressable
            accessibilityLabel={TOUCH_NAV_COPY.closeMenu}
            accessibilityRole="button"
            onPress={close}
            style={StyleSheet.absoluteFill}
          />
        </Animated.View>
        <Animated.View
          {...swipeBack.panHandlers}
          accessibilityLabel={TOUCH_NAV_COPY.sideMenu}
          accessibilityViewIsModal
          onAccessibilityEscape={close}
          style={[
            styles.panel,
            {
              width,
              transform: [
                {
                  translateX: progress.interpolate({
                    inputRange: [0, 1],
                    outputRange: [-width, 0],
                  }),
                },
              ],
            },
          ]}
        >
          <MenuContent session={session} />
        </Animated.View>
      </View>
    )
  )
}

// A strip down the left edge of Home that a swipe in from it slides the menu out from.
const EdgeSwipe = () => {
  const open = useTouchMenu((menu) => menu.open)
  const swipeOut = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, { dx, dy }) =>
          dx > SWIPE_START && Math.abs(dx) > Math.abs(dy),
        onPanResponderRelease: (_, { dx, vx }) => {
          if (isOpenedBy({ dx, vx })) open()
        },
      }),
    [open],
  )
  const styles = useStyles()
  return <View {...swipeOut.panHandlers} style={styles.edge} />
}

type TouchMenuProps = { session: AppQueries }

/**
 * The side menu of a phone or tablet, mounted once above the routes: out from a menu button in a
 * page's header, or from a swipe in from Home's left edge; the web's side menu's content, Home,
 * Studios, Continue watching, Binge, Coming soon, Favourites, Downloads, Libraries, the owner's
 * Streams, the pinned libraries and, below a rule, Settings. It stays off the video player and a
 * studio's page, which are the whole screen, and shuts itself when either opens.
 */
export const TouchMenu = ({ session }: TouchMenuProps) => {
  const pathname = usePathname()
  const isOpen = useTouchMenu((menu) => menu.isOpen)
  const close = useTouchMenu((menu) => menu.close)
  const isFullScreen = isFullScreenPath({ pathname })
  useEffect(() => {
    if (isFullScreen) close()
  }, [isFullScreen, close])
  return (
    !isFullScreen && (
      <>
        {!isOpen && hasEdgeSwipe({ pathname }) && <EdgeSwipe />}
        <Drawer session={session} />
      </>
    )
  )
}

const useStyles = themedStyles((colours) =>
  StyleSheet.create({
    scrim: { backgroundColor: colours.ground },
    panel: {
      position: 'absolute',
      top: 0,
      bottom: 0,
      left: 0,
      backgroundColor: colours.ground,
      borderRightWidth: 1,
      borderRightColor: colours.line,
    },
    edge: { position: 'absolute', top: 0, bottom: 0, left: 0, width: MENU_EDGE_WIDTH },
    content: { gap: SIZES.space1, paddingHorizontal: SIZES.space3 },
    heading: {
      color: colours.muted,
      fontSize: SIZES.textSm,
      fontWeight: '600',
      paddingTop: SIZES.space3,
    },
    divider: { height: 1, backgroundColor: colours.line, marginVertical: SIZES.space2 },
    entry: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SIZES.space2,
      minHeight: SIZES.fieldHeight,
      borderRadius: SIZES.radius,
    },
    words: { flexShrink: 1 },
    entryLabel: { color: colours.text, fontSize: SIZES.text },
    note: { color: colours.muted, fontSize: SIZES.text2xs, opacity: SERVER_NAME_OPACITY },
    pressed: { opacity: OPACITIES.pressed },
  }),
)
