import type { IconName } from '@raven/ui/iconDrawings'
import { usePathname } from 'expo-router'
import { useCallback, useState } from 'react'
import { type LayoutChangeEvent, Pressable, StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { CountedIcon } from '@/layouts/CountedIcon'
import { streamsLabelOf } from '@/layouts/streamingKit'
import { Text } from '@/layouts/Text'
import { TouchMoreSheet } from '@/layouts/TouchMoreSheet'
import { isFullScreenPath } from '@/layouts/touchMenuKit'
import { TOUCH_TABS, TOUCH_TABS_COPY, type TouchTab, activeTabOf } from '@/layouts/touchTabsKit'
import { useMenuGo } from '@/layouts/useMenuGo'
import { deviceKind } from '@/platform/devicePlatform'
import { DEVICE_KIND_TRAITS, NAV_KINDS } from '@/platform/platform'
import type { AppQueries } from '@/queries/useAppQueries'
import { usePeopleStreaming } from '@/queries/usePeopleStreaming'
import { APP_ROUTES, type Href } from '@/routes'
import { OPACITIES, SIZES } from '@/theme/appTheme'
import { themedStyles, useTheme } from '@/theme/useTheme'
import { APP_ICONS } from '@/theme/icons'

// Whether the tab bar shows: on an iPhone, anywhere but the video player and a studio's page.
export const useIsTabBarShown = (): boolean => {
  const pathname = usePathname()
  return DEVICE_KIND_TRAITS[deviceKind()].nav === NAV_KINDS.tabs && !isFullScreenPath({ pathname })
}

type TabButtonProps = {
  icon: IconName
  label: string
  isSelected: boolean
  // Whether the tab's sheet is up; left out for a tab that opens a page.
  isExpanded?: boolean
  // How many people are streaming, on a badge at its icon's corner and in what it is called aloud.
  people?: number
  onPress: () => void
}

// One slot of the bar: its icon over its name, on the moss while it is the page's.
const TabButton = ({
  icon,
  label,
  isSelected,
  isExpanded,
  people = 0,
  onPress,
}: TabButtonProps) => {
  const styles = useStyles()
  const colour = useTheme((theme) => (isSelected ? theme.palette.text : theme.palette.muted))
  return (
    <Pressable
      accessibilityLabel={streamsLabelOf({ label, people })}
      accessibilityRole="tab"
      accessibilityState={{ selected: isSelected, expanded: isExpanded }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.tab,
        isSelected && styles.tabSelected,
        pressed && styles.pressed,
      ]}
    >
      <CountedIcon colour={colour} count={people} name={icon} size={SIZES.textXl} />
      <Text numberOfLines={1} style={[styles.tabLabel, { color: colour }]}>
        {label}
      </Text>
    </Pressable>
  )
}

type PageTab = Exclude<TouchTab, typeof TOUCH_TABS.more>

type PageTabEntry = { icon: IconName; label: string; href: Href }

// The four tabs that open a page, in the bar's order.
const PAGE_TABS = {
  [TOUCH_TABS.home]: {
    icon: APP_ICONS.home,
    label: TOUCH_TABS_COPY.home,
    href: { pathname: APP_ROUTES.home, params: {} },
  },
  [TOUCH_TABS.binge]: {
    icon: APP_ICONS.popcorn,
    label: TOUCH_TABS_COPY.binge,
    href: { pathname: APP_ROUTES.binge, params: {} },
  },
  [TOUCH_TABS.favourites]: {
    icon: APP_ICONS.heart,
    label: TOUCH_TABS_COPY.favourites,
    href: { pathname: APP_ROUTES.favourites, params: {} },
  },
  [TOUCH_TABS.libraries]: {
    icon: APP_ICONS.libraries,
    label: TOUCH_TABS_COPY.libraries,
    href: { pathname: APP_ROUTES.libraries, params: {} },
  },
} as const satisfies Record<PageTab, PageTabEntry>

type MoreTabProps = Pick<TabButtonProps, 'isSelected' | 'onPress'> & {
  session: AppQueries
  isExpanded: boolean
}

/**
 * More, whose icon wears how many people are streaming for the owner, since its sheet holds
 * Streams. It is drawn, and so asks, only while the bar is.
 */
const MoreTab = ({ session, ...tab }: MoreTabProps) => {
  const people = usePeopleStreaming({ session })
  return <TabButton {...tab} icon={APP_ICONS.more} label={TOUCH_TABS_COPY.more} people={people} />
}

type TouchTabsProps = { session: AppQueries }

/**
 * An iPhone's way between pages, in place of the iPad's side menu, mounted once above the
 * routes: a bar along the foot of the screen, above the home indicator, of Home, Binge,
 * Favourites, Libraries and More, whose sheet holds Search, Continue watching, Studios, the
 * owner's Streams, Settings and the pinned libraries. The bar sits under the screens and the music
 * strip, so neither is hidden behind it, and stays off the video player and a studio's page, which
 * are the whole screen.
 */
export const TouchTabs = ({ session }: TouchTabsProps) => {
  const pathname = usePathname()
  const insets = useSafeAreaInsets()
  const go = useMenuGo()
  const styles = useStyles()
  const [isMoreOpen, setMoreOpen] = useState(false)
  const [barHeight, setBarHeight] = useState(0)
  const isFullScreen = isFullScreenPath({ pathname })
  const active = activeTabOf({ pathname, isMoreOpen })

  // Either opens over everything, so a sheet left up goes with the bar.
  if (isFullScreen && isMoreOpen) setMoreOpen(false)

  const closeMore = useCallback(() => setMoreOpen(false), [])
  const onBarLayout = ({ nativeEvent }: LayoutChangeEvent) =>
    setBarHeight(nativeEvent.layout.height)

  return (
    !isFullScreen && (
      <>
        <TouchMoreSheet
          barHeight={barHeight}
          isOpen={isMoreOpen}
          onClose={closeMore}
          session={session}
        />
        <View
          accessibilityLabel={TOUCH_TABS_COPY.bar}
          accessibilityRole="tablist"
          onLayout={onBarLayout}
          style={[
            styles.bar,
            {
              paddingBottom: Math.max(insets.bottom, SIZES.space1),
              paddingLeft: insets.left + SIZES.space1,
              paddingRight: insets.right + SIZES.space1,
            },
          ]}
        >
          {Object.entries(PAGE_TABS).map(([tab, entry]) => (
            <TabButton
              key={tab}
              icon={entry.icon}
              isSelected={active === tab}
              label={entry.label}
              onPress={() => {
                closeMore()
                go(entry.href)
              }}
            />
          ))}
          <MoreTab
            isExpanded={isMoreOpen}
            isSelected={active === TOUCH_TABS.more}
            session={session}
            onPress={() => setMoreOpen((isOpen) => !isOpen)}
          />
        </View>
      </>
    )
  )
}

const useStyles = themedStyles((colours) =>
  StyleSheet.create({
    bar: {
      flexDirection: 'row',
      gap: SIZES.space1,
      paddingTop: SIZES.space1,
      backgroundColor: colours.raised,
      borderTopWidth: 1,
      borderTopColor: colours.line,
    },
    tab: {
      flex: 1,
      alignItems: 'center',
      gap: SIZES.space0,
      paddingVertical: SIZES.space1,
      borderRadius: SIZES.radius,
    },
    tabSelected: { backgroundColor: colours.quiet },
    tabLabel: { fontSize: SIZES.textXs, fontWeight: '700' },
    pressed: { opacity: OPACITIES.pressed },
  }),
)
