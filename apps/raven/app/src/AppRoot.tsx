import AsyncStorage from '@react-native-async-storage/async-storage'
import { THEME_TONES } from '@raven/core'
import { followAccountServers } from '@raven/native'
import {
  IGNORED,
  IS_SIGN_IN_BYPASSED,
  accountIdOf,
  forgetOnAccountChange,
  tokenRenewalFor,
  useStoresLoaded,
} from '@raven/native/headless'
import { TopShelfSync } from '@raven/top-shelf'
import { configureStorage, createQueryClient } from '@raven/ui/headless'
import { QueryClientProvider } from '@tanstack/react-query'
import { Stack } from 'expo-router'
import { hideAsync, preventAutoHideAsync } from 'expo-splash-screen'
import { type ComponentType, Fragment, useEffect, useMemo } from 'react'
import { StatusBar, StyleSheet, View } from 'react-native'
import { SafeAreaInsetsContext, useSafeAreaInsets } from 'react-native-safe-area-context'

import { useAccountSession } from '@/account/session'
import { SuspensionBanner } from '@/account/SuspensionBanner'
import { DOWNLOAD_DEVICE } from '@/downloads/downloadDevice'
import { clearOnServerSwitch } from '@/queries/serverCache'
import { type AppQueries, useAppQueries } from '@/queries/useAppQueries'
import { stripEdge } from '@/layouts'
import { STRIP_EDGES } from '@/layouts/musicKit'
import { DrawnSheetHost } from '@/layouts/DrawnSheet.touch'
import { DEVICE_LAUNCHES } from '@/layouts/Launch'
import { TouchMenu } from '@/layouts/TouchMenu'
import { TouchTabs, useIsTabBarShown } from '@/layouts/TouchTabs'
import { MusicHost } from '@/music/MusicHost'
import { NowPlayingBar, useIsBarShown } from '@/music/NowPlayingBar'
import { deviceKind } from '@/platform/devicePlatform'
import { DEVICE_KIND_TRAITS, NAV_KINDS, type NavKind } from '@/platform/platform'
import { SCREEN_ORIENTATIONS } from '@/player/screenLock'
import { APP_ROUTES, APP_SCREENS } from '@/routes'
import { accountServers, useActiveServer } from '@/stores/activeServer'
import { configureAppPrefs } from '@/stores/appPrefs'
import { configureDownloads, useDownloads } from '@/stores/downloads'
import { configureLibraryViews } from '@/stores/libraryViews'
import { configureSideMenu } from '@/stores/sideMenu'
import { configureStudioSort } from '@/stores/studioSort'
import { followReduceMotion } from '@/stores/reduceMotion'
import { returnScreen } from '@/stores/screenFocus'
import { followDeviceTone, followSystemLook } from '@/theme/systemLook'
import { useTheme } from '@/theme/useTheme'
import { ContinueShelf } from '@/topShelf/ContinueShelf'
import { SIGNED_OUT_SHELF } from '@/topShelf/topShelf'

// One cache for the app's life, emptied whenever the active server or the signed-in account changes.
const queryClient = createQueryClient()

// The splash stays up until the stores are read (a TV's until its intro draws over it), so the theme picked is the first thing drawn; one the system cannot hold leaves the app as it is.
preventAutoHideAsync().catch(IGNORED)

const hideSplash = () => {
  hideAsync().catch(IGNORED)
}

const useTokenRenewal = tokenRenewalFor({ session: useAccountSession })

const loadStores = async (): Promise<void> => {
  /**
   * A store whose storage cannot be read starts from its defaults rather than holding
   * the app on a blank screen; the next write puts the file right.
   */
  await Promise.allSettled([
    configureStorage({ storage: AsyncStorage }),
    configureLibraryViews({ storage: AsyncStorage }),
    configureAppPrefs({ storage: AsyncStorage }),
    configureSideMenu({ storage: AsyncStorage }),
    configureStudioSort({ storage: AsyncStorage }),
    configureDownloads({ storage: AsyncStorage, ...DOWNLOAD_DEVICE }),
    useActiveServer.persist.rehydrate(),
    useAccountSession.persist.rehydrate(),
  ])
  /**
   * The account read back may not be the downloads' owner; downloads kept before they had
   * owners are claimed by it here. What a relaunch stopped then starts again once the servers
   * are known, and the splash waits for none of it.
   */
  const downloads = useDownloads.getState()
  await downloads.keepFor({ accountId: accountIdOf(useAccountSession.getState()) }).catch(IGNORED)
  downloads.resume().catch(IGNORED)
}

/**
 * Forgets the last account's answers and queue on every change of account. The downloads are
 * their owner's: another account signing in removes them, files and all; a sign-out and the
 * same account signing back in keep them, out of reach behind sign-in meanwhile. Hands back the
 * way to stop.
 */
const forgetAccount = (): (() => void) =>
  forgetOnAccountChange({
    session: useAccountSession,
    cache: queryClient,
    alsoForget: ({ accountId }) => {
      useDownloads.getState().keepFor({ accountId }).catch(IGNORED)
    },
  })

type ServerEventsProps = { session: AppQueries }

// Keeps the cache in step with the active server's event stream, while it is the active one.
const ServerEvents = ({ session }: ServerEventsProps) => {
  session.useServerEvents()
  return null
}

type DeviceNavProps = { session: AppQueries }

// What sign-in's screen asks of the navigator.
type SignInScreenOptions = { orientation?: typeof SCREEN_ORIENTATIONS.sideways }

// A TV moves by its remote's focus through each screen's own menus: nothing above the routes.
const FocusNav = () => null

// What each device moves between pages with, above the routes: the iPhone's tabs, the iPad's side menu.
const DEVICE_NAVS = {
  [NAV_KINDS.tabs]: TouchTabs,
  [NAV_KINDS.drawer]: TouchMenu,
  [NAV_KINDS.focus]: FocusNav,
} as const satisfies Record<NavKind, ComponentType<DeviceNavProps>>

/**
 * The player takes no gesture that moves between pages: a finger dragged along its timeline
 * scrubs, where the swipe from the edge would have gone back. Its own back button leaves. It
 * opens sideways, as most videos lie, so a phone turns with the opening and not after it; a
 * vertical video stands it upright once its size is known (`useScreenLock`).
 */
const PLAY_SCREEN_OPTIONS = {
  gestureEnabled: false,
  orientation: SCREEN_ORIENTATIONS.sideways,
} as const

/**
 * Sign-in lies sideways on an iPad, its form beside the code a phone scans; a phone keeps to
 * however it is held. iPadOS keeps the lock because the app asks for the whole screen
 * (`requireFullScreen` in `app.config.ts`).
 */
const SIGN_IN_SCREEN_OPTIONS = {
  [NAV_KINDS.tabs]: {},
  [NAV_KINDS.drawer]: { orientation: SCREEN_ORIENTATIONS.sideways },
  [NAV_KINDS.focus]: {},
} as const satisfies Record<NavKind, SignInScreenOptions>

// The routes, once the stores are read: every route but sign-in needs a server.
const AppRoutes = () => {
  const session = useAppQueries()
  const isSignedIn = useAccountSession((state) => state.session !== null)
  const ground = useTheme((theme) => theme.palette.ground)
  const tone = useTheme((theme) => theme.tone)
  const insets = useSafeAreaInsets()
  // A strip across the top of a TV takes no inset from the screens, which keep the foot.
  const isBarShown = useIsBarShown() && stripEdge === STRIP_EDGES.bottom
  const hasNav = session !== null && (isSignedIn || IS_SIGN_IN_BYPASSED)
  const isTabBarShown = useIsTabBarShown() && hasNav
  const DeviceNav = DEVICE_NAVS[DEVICE_KIND_TRAITS[deviceKind()].nav]
  const footless = useMemo(() => ({ ...insets, bottom: 0 }), [insets])
  const screenInsets = isBarShown || isTabBarShown ? footless : insets
  const stripInsets = isTabBarShown ? footless : insets
  const strip = session !== null && (
    <SafeAreaInsetsContext.Provider value={stripInsets}>
      <NowPlayingBar session={session} />
    </SafeAreaInsetsContext.Provider>
  )
  return (
    <QueryClientProvider client={queryClient}>
      <StatusBar barStyle={tone === THEME_TONES.light ? 'dark-content' : 'light-content'} />
      {/* The Apple TV's Top Shelf: Continue watching while the routes are open, else the invitation to sign in. */}
      <TopShelfSync
        session={hasNav ? session : null}
        signedOut={SIGNED_OUT_SHELF}
        SignedIn={ContinueShelf}
      />
      {/* One key for both, so a server switch remounts them together and no two siblings share it. */}
      {session !== null && (
        <Fragment key={session.server.id}>
          <ServerEvents session={session} />
          {/* Music plays above the routes, so leaving a screen stops nothing. */}
          <MusicHost session={session} />
        </Fragment>
      )}
      {/* A screen's opening focus comes back once the transition that reveals it has ended:
          on Android TV the transition takes the focus from anything asked for before then. */}
      <View style={styles.frame}>
        {/* A TV's music strip stands across the top, outside every screen, so no page scrolls it away. */}
        {stripEdge === STRIP_EDGES.top && strip}
        {/* The music strip or the tab bar keeps the bottom inset for itself, so the screens above pad none. */}
        <SafeAreaInsetsContext.Provider value={screenInsets}>
          <Stack
            screenListeners={{
              transitionEnd: ({ target, data }) => {
                if (target !== undefined && !data.closing) returnScreen({ screen: target })
              },
            }}
            screenOptions={{ headerShown: false, contentStyle: { backgroundColor: ground } }}
          >
            <Stack.Protected
              guard={session !== null && (isSignedIn || IS_SIGN_IN_BYPASSED)}
              redirectTo={APP_ROUTES.signIn}
            >
              <Stack.Screen name={APP_SCREENS.home} />
              <Stack.Screen name={APP_SCREENS.item} />
              <Stack.Screen name={APP_SCREENS.itemImages} />
              <Stack.Screen name={APP_SCREENS.library} />
              <Stack.Screen name={APP_SCREENS.play} options={PLAY_SCREEN_OPTIONS} />
              <Stack.Screen name={APP_SCREENS.album} />
              <Stack.Screen name={APP_SCREENS.artist} />
              <Stack.Screen name={APP_SCREENS.saga} />
              <Stack.Screen name={APP_SCREENS.playlist} />
              <Stack.Screen name={APP_SCREENS.nowPlaying} />
              <Stack.Screen name={APP_SCREENS.search} />
              <Stack.Screen name={APP_SCREENS.favourites} />
              <Stack.Screen name={APP_SCREENS.continueWatching} />
              <Stack.Screen name={APP_SCREENS.comingSoon} />
              <Stack.Screen name={APP_SCREENS.comingSoonShelf} />
              <Stack.Screen name={APP_SCREENS.comingSoonTitle} />
              <Stack.Screen name={APP_SCREENS.person} />
              <Stack.Screen name={APP_SCREENS.libraries} />
              <Stack.Screen name={APP_SCREENS.studios} />
              <Stack.Screen name={APP_SCREENS.studio} />
              <Stack.Screen name={APP_SCREENS.settings} />
              <Stack.Screen name={APP_SCREENS.settingsSection} />
              <Stack.Screen name={APP_SCREENS.downloads} />
              <Stack.Screen name={APP_SCREENS.streams} />
              <Stack.Screen name={APP_SCREENS.link} />
              <Stack.Screen name={APP_SCREENS.scrobbling} />
            </Stack.Protected>
            <Stack.Screen
              name={APP_SCREENS.signIn}
              options={SIGN_IN_SCREEN_OPTIONS[DEVICE_KIND_TRAITS[deviceKind()].nav]}
            />
          </Stack>
        </SafeAreaInsetsContext.Provider>
        {/* Under the thumb the strip sits under the screens while a track plays, over the tab bar, which keeps the inset. */}
        {stripEdge === STRIP_EDGES.bottom && strip}
        {/* An iPhone's tab bar along the foot, or an iPad's side menu over the routes and the strip. */}
        {hasNav && <DeviceNav key={session.server.id} session={session} />}
        {/* Over every screen and the navigation, while the signed-in account is suspended. */}
        {hasNav && <SuspensionBanner session={session} />}
        {/* The sheets raven draws where the system has none, over everything else. */}
        <DrawnSheetHost />
      </View>
    </QueryClientProvider>
  )
}

const styles = StyleSheet.create({ frame: { flex: 1 } })

/**
 * Loads what the app keeps on the device before any route renders, then the routes. Every
 * route but sign-in needs a server, so without one they send the viewer to sign in. Until the
 * prefs are read the splash stays up and the app paints nothing, so the first frame of a theme
 * is the one picked, never the default's on its way to it; the splash goes once that frame is
 * drawn, and after that a theme picked in Settings repaints everything at once. A TV opens on
 * Raven's mark instead, which takes over from the splash at once and fades and takes itself off
 * once the routes are drawn under it (`DEVICE_LAUNCHES`).
 */
export const AppRoot = () => {
  const isLoaded = useStoresLoaded({ load: loadStores })
  useTokenRenewal()

  useEffect(forgetAccount, [])
  useEffect(() => clearOnServerSwitch({ client: queryClient, store: useActiveServer }), [])
  useEffect(() => followReduceMotion(), [])
  useEffect(() => followDeviceTone(), [])
  useEffect(() => (isLoaded ? followSystemLook() : undefined), [isLoaded])
  useEffect(
    () =>
      isLoaded
        ? followAccountServers({ sync: accountServers.sync, session: useAccountSession })
        : undefined,
    [isLoaded],
  )

  const Launch = DEVICE_LAUNCHES[DEVICE_KIND_TRAITS[deviceKind()].nav]

  return (
    <>
      {isLoaded && <AppRoutes />}
      <Launch isReady={isLoaded} onShown={hideSplash} />
    </>
  )
}
