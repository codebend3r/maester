import {
  countValueOf,
  KIT_COPY,
  type LibraryCategory,
  LIBRARY_ICONS,
  LIBRARY_LABELS,
  LIBRARY_PAGE_COPY,
  LIBRARY_SEGMENTS,
  type LibrarySegment,
  SETTINGS_COPY,
  SHARED_CATEGORIES,
  type WrenIconName,
} from '@raven/wren'
import { type Href, usePathname, useRouter } from 'expo-router'
import type { ComponentType } from 'react'
import { Pressable, ScrollView, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { wrenVersion } from '@/about/version'
import { WrenLockup, WrenMark } from '@/components/WrenLockup'
import { useDownloadsSummary } from '@/screens/library/downloadsSummary'
import { type WrenSession, useWren } from '@raven/wren-native'
import { WREN_TABS, collectionPathOf, libraryHref } from '@raven/wren-native/headless'
import { TAB_PLACES } from '@/shell/places'
import {
  type WrenTheme,
  themedStyles,
  useIsPortrait,
  useWrenTheme,
  WrenIcon,
} from '@/theme/wrenTheme'
import { FONTS, RADIUS, SHELL_SIZES, SIZE, SPACE, TYPE } from '@/theme/wrenTokens'
import { pressedStyleOf } from '@/ui/press'
import { ServerStatusChip } from '@/ui/ServerStatusChip'
import { Unseen } from '@/ui/Unseen'

const useStyles = themedStyles(({ colors }: WrenTheme) => ({
  sidebar: {
    backgroundColor: colors.surface,
    borderRightColor: colors.line,
    borderRightWidth: SIZE.hairline,
    flexGrow: 0,
    width: SHELL_SIZES.tabletSidebar,
  },
  rail: { width: SHELL_SIZES.tabletRail },
  // Grown to the sidebar's height, so Settings keeps to its foot until the places outgrow it.
  places: { flexGrow: 1, gap: SPACE.s1, paddingBottom: SPACE.s4, paddingHorizontal: SPACE.s3 },
  // The lockup's height and the room under it, whichever of the lockup or the mark is drawn.
  lockup: {
    justifyContent: 'center',
    minHeight: SIZE.lockup + SPACE.s6,
    paddingBottom: SPACE.s6,
    paddingHorizontal: SPACE.s2,
  },
  // The mark stands over the icons, its centre on theirs.
  railLockup: { paddingHorizontal: SPACE.s3 + (SIZE.navIcon - SIZE.largeIcon) / 2 },
  overline: {
    ...TYPE.overline,
    color: colors.text3,
    paddingHorizontal: SPACE.s3,
    paddingTop: SPACE.s5,
  },
  spacer: { flex: 1 },
  item: {
    alignItems: 'center',
    alignSelf: 'stretch',
    borderRadius: RADIUS.item,
    flexDirection: 'row',
    gap: SIZE.rowGap,
    minHeight: SHELL_SIZES.sidebarItem,
    paddingHorizontal: SPACE.s3,
  },
  active: { backgroundColor: colors.accentSoft },
  label: { ...TYPE.rowTitle, color: colors.text, flex: 1 },
  activeLabel: {
    ...TYPE.rowTitle,
    color: colors.accentText,
    flex: 1,
    fontFamily: FONTS.bodySemiBold,
  },
  value: { ...TYPE.time, color: colors.text3 },
  activeValue: { ...TYPE.time, color: colors.accentText },
  // Its ring is the sidebar's ground, so the dot stands clear of the icon it sits on.
  busyDot: {
    backgroundColor: colors.accent,
    borderColor: colors.surface,
    borderRadius: RADIUS.pill,
    borderWidth: SHELL_SIZES.busyDotRing,
    height: SHELL_SIZES.busyDot,
    position: 'absolute',
    right: -SHELL_SIZES.busyDotOverhang,
    top: -SHELL_SIZES.busyDotOverhang,
    width: SHELL_SIZES.busyDot,
  },
  version: {
    ...TYPE.small,
    color: colors.text3,
    paddingHorizontal: SPACE.s3,
    paddingTop: SPACE.s2,
  },
}))

// One place the sidebar opens: its name, its drawing, its address and the path it shows at.
type SidebarPlace = { key: string; label: string; icon: WrenIconName; href: Href; path: string }

type TabPlaceProps = { label: string; icon: WrenIconName; path: string }

const tabPlace = ({ label, icon, path }: TabPlaceProps): SidebarPlace => ({
  key: path,
  label,
  icon,
  href: path,
  path,
})

type CollectionPlaceProps = Omit<LibraryCategory, 'kind'> & { kind: LibrarySegment }

// One of Library's categories, or Downloads, as a place the sidebar opens.
const collectionPlace = ({ kind, label, icon }: CollectionPlaceProps): SidebarPlace => ({
  key: kind,
  label,
  icon,
  href: libraryHref(kind),
  path: collectionPathOf(kind),
})

// Home and Search, at the sidebar's top, with Downloads third under them.
const TOP_PLACES = [
  tabPlace(TAB_PLACES[WREN_TABS.home]),
  tabPlace(TAB_PLACES[WREN_TABS.search]),
] as const

const DOWNLOADS_PLACE = collectionPlace({
  kind: LIBRARY_SEGMENTS.downloads,
  label: LIBRARY_LABELS[LIBRARY_SEGMENTS.downloads],
  icon: LIBRARY_ICONS[LIBRARY_SEGMENTS.downloads],
})

// Library's categories, under its overline, in Library's order.
const LIBRARY_PLACES = SHARED_CATEGORIES.map(collectionPlace)

const SETTINGS_PLACE = tabPlace(TAB_PLACES[WREN_TABS.settings])

const LOGO_VIEWS = { lockup: 'lockup', mark: 'mark' } as const

type LogoView = (typeof LOGO_VIEWS)[keyof typeof LOGO_VIEWS]

const SidebarMark = () => <WrenMark size={SIZE.largeIcon} />

const SidebarLockup = () => <WrenLockup size={SIZE.lockup} />

// The lockup on the open sidebar, the bird alone on the rail, as the web's sidebar draws them.
const LOGOS = {
  [LOGO_VIEWS.lockup]: SidebarLockup,
  [LOGO_VIEWS.mark]: SidebarMark,
} as const satisfies Record<LogoView, ComponentType>

// The rail's dot over an icon, which a test finds it by, since it is a drawing alone.
export const BUSY_DOT_TEST_ID = 'sidebar-busy'

type SidebarItemProps = {
  place: SidebarPlace
  isRail: boolean
  // How many it holds, at the open sidebar's right; left out for none.
  value?: string
  // What a screen reader hears in place of its name alone.
  spoken?: string
  // Whether the rail, with no room for words, marks its icon with a dot.
  isBusy?: boolean
}

// One of the sidebar's places, bright on a soft red ground while it is the page showing.
function SidebarItem({
  place,
  isRail,
  value,
  spoken = place.label,
  isBusy = false,
}: SidebarItemProps) {
  const styles = useStyles()
  const { colors } = useWrenTheme()
  const router = useRouter()
  const isActive = usePathname() === place.path
  return (
    <Pressable
      accessibilityLabel={spoken}
      accessibilityRole="link"
      accessibilityState={{ selected: isActive }}
      onPress={() => router.navigate(place.href)}
      style={pressedStyleOf({
        style: [styles.item, isActive && styles.active],
      })}
    >
      <View>
        <WrenIcon
          color={isActive ? colors.accentText : colors.text2}
          name={place.icon}
          size={SIZE.navIcon}
        />
        {isRail && isBusy && <View style={styles.busyDot} testID={BUSY_DOT_TEST_ID} />}
      </View>
      {!isRail && <Text style={isActive ? styles.activeLabel : styles.label}>{place.label}</Text>}
      {!isRail && value !== undefined && (
        <Text style={isActive ? styles.activeValue : styles.value}>{value}</Text>
      )}
    </Pressable>
  )
}

type DownloadsItemProps = { session: WrenSession; isRail: boolean }

/**
 * Downloads, always there whatever is downloaded: how many albums and playlists at its right, a
 * dot on the rail's icon while something downloads, and the whole of it said aloud. It alone
 * follows the downloads, so the sidebar is not drawn again as each track comes in.
 */
function DownloadsItem({ session, isRail }: DownloadsItemProps) {
  const { count, isDownloading, line } = useDownloadsSummary(session.server.id)
  return (
    <SidebarItem
      isBusy={isDownloading}
      isRail={isRail}
      place={DOWNLOADS_PLACE}
      spoken={KIT_COPY.labelled({ label: DOWNLOADS_PLACE.label, value: line })}
      value={countValueOf({ n: count })}
    />
  )
}

/**
 * The tablet's sidebar: the lockup, Home, Search and Downloads, Library's categories, then
 * Settings, the server's status and Wren's version at its foot, as the web's sidebar has them. Held
 * upright, it folds to a rail: the same places with only their words gone, the bird over them,
 * every icon where the open sidebar has it, each still named for a screen reader.
 */
export function TabletSidebar() {
  const styles = useStyles()
  const isRail = useIsPortrait()
  const Logo = LOGOS[isRail ? LOGO_VIEWS.mark : LOGO_VIEWS.lockup]
  const session = useWren()
  const { top } = useSafeAreaInsets()
  return (
    <ScrollView
      contentContainerStyle={[styles.places, { paddingTop: top + SPACE.s4 }]}
      showsVerticalScrollIndicator={false}
      style={[styles.sidebar, isRail && styles.rail]}
    >
      <View style={[styles.lockup, isRail && styles.railLockup]}>
        <Logo />
      </View>
      {TOP_PLACES.map((place) => (
        <SidebarItem isRail={isRail} key={place.key} place={place} />
      ))}
      {session !== null && <DownloadsItem isRail={isRail} session={session} />}
      {/* On the rail the overline and the status keep their room, only unseen, so no row moves. */}
      <Unseen isUnseen={isRail}>
        <Text accessibilityRole="header" style={styles.overline}>
          {LIBRARY_PAGE_COPY.title}
        </Text>
      </Unseen>
      {LIBRARY_PLACES.map((place) => (
        <SidebarItem isRail={isRail} key={place.key} place={place} />
      ))}
      <View style={styles.spacer} />
      <SidebarItem isRail={isRail} place={SETTINGS_PLACE} />
      {session !== null && (
        <Unseen isUnseen={isRail}>
          <ServerStatusChip session={session} />
        </Unseen>
      )}
      <Unseen isUnseen={isRail}>
        <Text style={styles.version}>{SETTINGS_COPY.versionOf(wrenVersion)}</Text>
      </Unseen>
    </ScrollView>
  )
}
