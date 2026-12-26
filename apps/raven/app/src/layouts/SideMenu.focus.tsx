import { REQUESTS_COPY, STREAMING_COPY, STUDIOS_COPY } from '@raven/core'
import { hasSeveralServers } from '@raven/native/headless'
import { useIsFocused, useRouter } from 'expo-router'
import { StyleSheet, View } from 'react-native'

import { useOwnerId } from '@/account/useOwnerId'
import { FAVOURITES_ENTRY, FORM_COPY, LIBRARIES_ENTRY, SERVER_SWITCHER_COPY } from '@/layouts/copy'
import { FocusBand } from '@/layouts/FocusBand'
import { Logo } from '@/layouts/Logo'
import { PickerList, usePickerList } from '@/layouts/Picker.focus'
import { SEARCH_EVERY_LIBRARY, SETTINGS_ENTRY, type ShelvesProps } from '@/layouts/shelfKit'
import { FootButtons } from '@/layouts/SideMenuFoot.focus'
import { PinnedList } from '@/layouts/SideMenuPinned.focus'
import {
  MENU_ICON,
  MENU_PLACES,
  MenuRow,
  OpenerRow,
  type OpenerRowProps,
} from '@/layouts/SideMenuRow.focus'
import { Text, TEXT_VARIANTS } from '@/layouts/Text'
import { BINGE_COPY } from '@/queries/bingeCards'
import { CONTINUE_WATCHING } from '@/queries/homeShelves'
import { type AppQueries, useAppQueries } from '@/queries/useAppQueries'
import { usePeopleStreaming } from '@/queries/usePeopleStreaming'
import { APP_ROUTES } from '@/routes'
import { useActiveServer } from '@/stores/activeServer'
import { isMenuOpen, useSideMenu } from '@/stores/sideMenu'
import { APP_ICONS } from '@/theme/icons'
import { TV_SIZES, tvSize } from '@/theme/tvSizes'
import { themedStyles, useTheme } from '@/theme/useTheme'

// How wide the menu stands open.
const OPEN_WIDTH = tvSize(344)

// How wide it stands folded: an icon inside its row's padding and ring, inside the menu's padding.
const FOLDED_WIDTH = MENU_ICON + 2 * (TV_SIZES.space2 + TV_SIZES.space2 + TV_SIZES.tvFocusRing)

// How dark the page stands under a menu open over it.
const PAGE_DIM = 0.45

/**
 * How much room the menu keeps beside the page: its open width while pinned, else its folded
 * width, since a folded menu opens over the page rather than pushing it along.
 */
export const useSideMenuRoom = (): number =>
  useSideMenu((menu) => (menu.isPinned ? OPEN_WIDTH : FOLDED_WIDTH))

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
  const active = servers.find(({ id }) => id === activeId)
  const { open, label, list } = usePickerList({
    label: SERVER_SWITCHER_COPY.server,
    options: servers.map(({ id, name }) => ({ key: id, label: name })),
    value: activeId,
    onChoose: activate,
  })
  return (
    hasSeveralServers({ servers }) && (
      <>
        <MenuRow
          hasList
          icon={APP_ICONS.globe}
          label={active?.name ?? label}
          onPress={open}
          spoken={label}
        />
        <PickerList {...list} />
      </>
    )
  )
}

type Place = Pick<OpenerRowProps, 'place' | 'icon' | 'label'> & {
  path: (typeof APP_ROUTES)[keyof typeof APP_ROUTES]
}

// The screens the menu opens under its search, in its order.
const PLACES = [
  {
    place: MENU_PLACES.studios,
    icon: APP_ICONS.studio,
    label: STUDIOS_COPY.title,
    path: APP_ROUTES.studios,
  },
  {
    place: MENU_PLACES.continueWatching,
    icon: APP_ICONS.continue,
    label: CONTINUE_WATCHING,
    path: APP_ROUTES.continueWatching,
  },
  {
    place: MENU_PLACES.binge,
    icon: APP_ICONS.popcorn,
    label: BINGE_COPY.title,
    path: APP_ROUTES.binge,
  },
  {
    place: MENU_PLACES.comingSoon,
    icon: APP_ICONS.calendar,
    label: REQUESTS_COPY.title,
    path: APP_ROUTES.comingSoon,
  },
  {
    place: MENU_PLACES.favourites,
    icon: APP_ICONS.heart,
    label: FAVOURITES_ENTRY.label,
    path: APP_ROUTES.favourites,
  },
  {
    place: MENU_PLACES.libraries,
    icon: APP_ICONS.libraries,
    label: LIBRARIES_ENTRY.label,
    path: APP_ROUTES.libraries,
  },
] as const satisfies readonly Place[]

type OwnersStreamsProps = { session: AppQueries }

const OwnersStreams = ({ session }: OwnersStreamsProps) => {
  const router = useRouter()
  const isInFront = useIsFocused()
  const people = usePeopleStreaming({ session, isInFront })
  return (
    <OpenerRow
      icon={APP_ICONS.playback}
      label={STREAMING_COPY.title}
      onPress={() => router.push(APP_ROUTES.streams)}
      people={people}
      place={MENU_PLACES.streams}
    />
  )
}

type AccountStreamsProps = { session: AppQueries }

const AccountStreams = ({ session }: AccountStreamsProps) =>
  useOwnerId(session) !== null && <OwnersStreams session={session} />

// The owner's way to Streams, its icon wearing how many people are streaming; nobody else has one.
const StreamsRow = () => {
  const session = useAppQueries()
  return session !== null && <AccountStreams session={session} />
}

type SideMenuProps = Pick<ShelvesProps, 'onSearch' | 'onSettings' | 'onOpenPinned' | 'libraries'>

/**
 * The side menu, as the web's: Raven's mark, the server in use while there are several, the
 * search, Studios, Continue watching, Binge, Requests, Favourites, every library and, for the
 * owner, Streams with how many people are streaming on its icon, then the pinned
 * libraries of every server under their heading, each with its icon and, while there are several,
 * its server's name, and at the foot Settings, the theme and the toggle that pins the menu open,
 * kept on this device. The head and the foot stand still, and only the pinned libraries between
 * them scroll. It is folded to the icons of its places and Settings until the remote moves into
 * it, when it opens over the dimmed page, labels, pinned libraries and all, and folds again as
 * the remote leaves; pinned, it stays open beside the page. It is the left column of Home on a
 * TV, the remote's way to every library, drawn over the page: the page keeps `useSideMenuRoom`
 * for it. It is one focus band down the screen's whole height, so Left from beside the gap in the
 * folded menu still reaches a row, and Up and Down stay in it, so Down from the last place reaches
 * Settings at the foot, never the page beside it.
 */
export const SideMenu = ({ libraries, onSearch, onSettings, onOpenPinned }: SideMenuProps) => {
  const isOpen = useSideMenu(isMenuOpen)
  const isPinned = useSideMenu((menu) => menu.isPinned)
  const shade = useTheme((theme) => theme.overPicture.ground)
  const router = useRouter()
  const styles = useStyles()
  const hasList = isOpen && libraries.length > 0
  return (
    <>
      {isOpen && !isPinned && (
        <View pointerEvents="none" style={[styles.dim, { backgroundColor: shade }]} />
      )}
      <View style={[styles.menu, !isOpen && styles.folded]}>
        <FocusBand isColumn isFilling>
          <View style={styles.column}>
            <View style={styles.mark}>
              <Logo width={MENU_ICON} />
              {isOpen && (
                <Text aria-hidden style={styles.wordmark} variant={TEXT_VARIANTS.display}>
                  {FORM_COPY.wordmark}
                </Text>
              )}
            </View>
            <ServerChoice />
            <View>
              <MenuRow
                icon={APP_ICONS.search}
                label={SEARCH_EVERY_LIBRARY.text}
                onPress={onSearch}
              />
              {PLACES.map(({ path, ...row }) => (
                <OpenerRow key={row.place} {...row} onPress={() => router.push(path)} />
              ))}
              <StreamsRow />
            </View>
            {hasList && (
              <>
                <View style={styles.rule} />
                <PinnedList libraries={libraries} onOpenPinned={onOpenPinned} />
              </>
            )}
            {!hasList && <View style={styles.list} />}
            <View style={styles.rule} />
            <View style={styles.foot}>
              <View style={styles.settings}>
                <OpenerRow
                  icon={APP_ICONS.settings}
                  label={SETTINGS_ENTRY.label}
                  onPress={onSettings}
                  place={MENU_PLACES.settings}
                />
              </View>
              {isOpen && <FootButtons />}
            </View>
          </View>
        </FocusBand>
      </View>
    </>
  )
}

const useStyles = themedStyles((colours) =>
  StyleSheet.create({
    dim: { ...StyleSheet.absoluteFill, zIndex: 1, opacity: PAGE_DIM },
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
    column: {
      flex: 1,
      gap: tvSize(10),
      paddingHorizontal: TV_SIZES.space2,
      paddingTop: TV_SIZES.space4,
      paddingBottom: TV_SIZES.space3,
    },
    // In line with the rows' icons, inside their ring and padding.
    mark: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: TV_SIZES.space2,
      paddingHorizontal: TV_SIZES.space2 + TV_SIZES.tvFocusRing,
    },
    wordmark: { color: colours.text, fontSize: TV_SIZES.textLg },
    rule: { height: 1, backgroundColor: colours.line },
    list: { flex: 1 },
    foot: { flexDirection: 'row', alignItems: 'center' },
    settings: { flex: 1 },
  }),
)
