import { usePrefetchQuery } from '@tanstack/react-query'
import { type ComponentType, Suspense, useEffect } from 'react'
import { Route, Routes, useLocation } from 'react-router-dom'
import {
  AUTH_ROUTES,
  DESKTOP_PATHS,
  type DownloadView,
  REQUESTS_PAGES,
  STUDIO_PATHS,
  UPCOMING_SHELVES,
} from '@raven/core'
import { Toaster } from '@raven/ui'
import { lazyPage } from '@raven/ui/headless'
import { AuthGate } from '@/components/AuthGate/AuthGate'
import { LoadingScreen } from '@/components/LoadingScreen/LoadingScreen'
import { HomeSkeleton } from '@/pages/HomePage/HomeSkeleton'
import { PendingPage } from '@/pages/PendingPage/PendingPage'
import { SuspensionBanner } from '@/components/SuspensionBanner/SuspensionBanner'
import { NOW_PLAYING_PATH, PLAYLIST_ROUTE } from '@/lib/music'
import { MUSIC_PATHS } from '@/lib/musicPaths'
import { MUSIC_LIBRARY_SECTIONS } from '@/pages/MusicLibraryPage/sections'
import { CheckEmailPage } from '@/pages/CheckEmailPage/CheckEmailPage'
import { ConfirmPage } from '@/pages/ConfirmPage/ConfirmPage'
import { ForgotPasswordPage } from '@/pages/ForgotPasswordPage/ForgotPasswordPage'
import { ResetPasswordPage } from '@/pages/ResetPasswordPage/ResetPasswordPage'
import { SignInPage } from '@/pages/SignInPage/SignInPage'
import { SignUpPage } from '@/pages/SignUpPage/SignUpPage'
import type { BrowserDownloads } from '@/browserDownloads/engine'
import { keepOfflinePages } from '@/browserDownloads/keepOffline'
import { BROWSER_PLAY_PATH } from '@/browserDownloads/paths'
import { useBrowserDownloads } from '@/stores/browserDownloads'
import { type AppHostKind, APP_HOSTS, useAppHost } from '@/stores/appHost'
import { useDownloadsHostOrNone } from '@/stores/downloadsHost'
import { useIsServed } from '@/lib/accessState'
import { heroQuery, homeInProgressQuery } from '@/lib/queries'
import { useLogToasts } from '@/lib/useLogToasts'
import { APP_PATHS, comingSoonShelfPath } from '@/lib/appPaths'
import { DOWNLOADS_PATHS } from '@/downloads/paths'

// What react-router matches when no other route of a frame does.
const NOT_FOUND_ROUTE = '*'

// The music library's five lists, each at its own address.
const MUSIC_LIBRARY_ROUTES = [
  { path: MUSIC_PATHS.albums, section: MUSIC_LIBRARY_SECTIONS.albums },
  { path: MUSIC_PATHS.artists, section: MUSIC_LIBRARY_SECTIONS.artists },
  { path: MUSIC_PATHS.noArtwork, section: MUSIC_LIBRARY_SECTIONS.noArtwork },
  { path: MUSIC_PATHS.songs, section: MUSIC_LIBRARY_SECTIONS.songs },
  { path: MUSIC_PATHS.playlists, section: MUSIC_LIBRARY_SECTIONS.playlists },
] as const

// Logs every toast raised here on the server, for the account's Notifications page.
const LogToasts = () => {
  useLogToasts()
  return null
}

/**
 * Only the account pages load with the app: a first visit lands on the sign-in page, and every
 * page behind the gate, with the shells and the player around them, loads as a chunk of its own
 * the first time a route asks for it, so a visitor who is signed out downloads none of it.
 */
const loadAppShell = () =>
  import('@/components/AppShell/AppShell').then((module) => module.AppShell)
const AppShell = lazyPage(loadAppShell)
const MusicShell = lazyPage(() =>
  import('@/components/MusicShell/MusicShell').then((module) => module.MusicShell),
)
const loadPlayerLayer = () =>
  import('@/components/PlayerLayer/PlayerLayer').then((module) => module.PlayerLayer)
const PlayerLayer = lazyPage(loadPlayerLayer)
const DesktopHost = lazyPage(() =>
  import('@/desktop/DesktopHost').then((module) => module.DesktopHost),
)
const FavouritesPage = lazyPage(() =>
  import('@/pages/FavouritesPage/FavouritesPage').then((module) => module.FavouritesPage),
)
const LinkPage = lazyPage(() =>
  import('@/pages/LinkPage/LinkPage').then((module) => module.LinkPage),
)
const HistoryPage = lazyPage(() =>
  import('@/pages/HistoryPage/HistoryPage').then((module) => module.HistoryPage),
)
const NotificationsPage = lazyPage(() =>
  import('@/pages/NotificationsPage/NotificationsPage').then((module) => module.NotificationsPage),
)
const loadHomePage = () => import('@/pages/HomePage/HomePage').then((module) => module.HomePage)
const HomePage = lazyPage(loadHomePage)
const LibrariesPage = lazyPage(() =>
  import('@/pages/LibrariesPage/LibrariesPage').then((module) => module.LibrariesPage),
)
const LibraryPage = lazyPage(() =>
  import('@/pages/LibraryPage/LibraryPage').then((module) => module.LibraryPage),
)
const EpisodePage = lazyPage(() =>
  import('@/pages/EpisodePage/EpisodePage').then((module) => module.EpisodePage),
)
const MoviePage = lazyPage(() =>
  import('@/pages/MoviePage/MoviePage').then((module) => module.MoviePage),
)
const SeasonPage = lazyPage(() =>
  import('@/pages/SeasonPage/SeasonPage').then((module) => module.SeasonPage),
)
const SagaPage = lazyPage(() =>
  import('@/pages/SagaPage/SagaPage').then((module) => module.SagaPage),
)
const StudioShell = lazyPage(() =>
  import('@/components/StudioShell/StudioShell').then((module) => module.StudioShell),
)
const StudiosPage = lazyPage(() =>
  import('@/pages/StudiosPage/StudiosPage').then((module) => module.StudiosPage),
)
const StudioPage = lazyPage(() =>
  import('@/pages/StudioPage/StudioPage').then((module) => module.StudioPage),
)
const LibraryStudioPage = lazyPage(() =>
  import('@/pages/StudioPage/StudioPage').then((module) => module.LibraryStudioPage),
)
const ShowPage = lazyPage(() =>
  import('@/pages/ShowPage/ShowPage').then((module) => module.ShowPage),
)
const NotFoundPage = lazyPage(() =>
  import('@/pages/NotFoundPage/NotFoundPage').then((module) => module.NotFoundPage),
)
const PersonPage = lazyPage(() =>
  import('@/pages/PersonPage/PersonPage').then((module) => module.PersonPage),
)
const GetPage = lazyPage(() => import('@/pages/GetPage/GetPage').then((module) => module.GetPage))
const loadWatchPage = () => import('@/pages/WatchPage/WatchPage').then((module) => module.WatchPage)
const WatchPage = lazyPage(loadWatchPage)
const BingePage = lazyPage(() =>
  import('@/pages/BingePage/BingePage').then((module) => module.BingePage),
)
const ContinueWatchingPage = lazyPage(() =>
  import('@/pages/ContinueWatchingPage/ContinueWatchingPage').then(
    (module) => module.ContinueWatchingPage,
  ),
)
const ComingSoonPage = lazyPage(() =>
  import('@/pages/ComingSoonPage/ComingSoonPage').then((module) => module.ComingSoonPage),
)
const UpcomingShelfPage = lazyPage(() =>
  import('@/pages/ComingSoonPage/UpcomingShelfPage').then((module) => module.UpcomingShelfPage),
)
const UpcomingTitlePage = lazyPage(() =>
  import('@/pages/ComingSoonPage/UpcomingTitlePage').then((module) => module.UpcomingTitlePage),
)
const RequestsCheckoutPage = lazyPage(() =>
  import('@/pages/RequestsCheckoutPage/RequestsCheckoutPage').then(
    (module) => module.RequestsCheckoutPage,
  ),
)
const AlbumPage = lazyPage(() =>
  import('@/pages/AlbumPage/AlbumPage').then((page) => page.AlbumPage),
)
const ArtistPage = lazyPage(() =>
  import('@/pages/ArtistPage/ArtistPage').then((page) => page.ArtistPage),
)
const PlaylistPage = lazyPage(() =>
  import('@/pages/PlaylistPage/PlaylistPage').then((page) => page.PlaylistPage),
)
const NowPlayingPage = lazyPage(() =>
  import('@/pages/NowPlayingPage/NowPlayingPage').then((page) => page.NowPlayingPage),
)
const MixPage = lazyPage(() => import('@/pages/MixPage/MixPage').then((page) => page.MixPage))
const MusicHomePage = lazyPage(() =>
  import('@/pages/MusicHomePage/MusicHomePage').then((page) => page.MusicHomePage),
)
const MusicLibraryPage = lazyPage(() =>
  import('@/pages/MusicLibraryPage/MusicLibraryPage').then((page) => page.MusicLibraryPage),
)
const MusicSearchPage = lazyPage(() =>
  import('@/pages/MusicSearchPage/MusicSearchPage').then((page) => page.MusicSearchPage),
)
const PlayHistoryPage = lazyPage(() =>
  import('@/pages/PlayHistoryPage/PlayHistoryPage').then((page) => page.PlayHistoryPage),
)
const EveryonesHistoryPage = lazyPage(() =>
  import('@/pages/PlayHistoryPage/PlayHistoryPage').then((page) => page.EveryonesHistoryPage),
)
const StreamsPage = lazyPage(() =>
  import('@/pages/StreamsPage/StreamsPage').then((page) => page.StreamsPage),
)
const BugReportsPage = lazyPage(() =>
  import('@/pages/BugReportsPage/BugReportsPage').then((page) => page.BugReportsPage),
)
const CuratePage = lazyPage(() =>
  import('@/pages/CuratePage/CuratePage').then((page) => page.CuratePage),
)
const loadSettingsPage = () =>
  import('@/pages/SettingsPage/SettingsPage').then((page) => page.SettingsPage)
const SettingsPage = lazyPage(loadSettingsPage)
const AdminRedirect = lazyPage(() =>
  import('@/pages/SettingsPage/AdminRedirect').then((page) => page.AdminRedirect),
)
const ShortcutsPage = lazyPage(() =>
  import('@/pages/ShortcutsPage/ShortcutsPage').then((page) => page.ShortcutsPage),
)
const DesignPage = lazyPage(() =>
  import('@/pages/DesignPage/DesignPage').then((page) => page.DesignPage),
)
const loadDownloadsPage = () =>
  import('@/downloads/DownloadsPage/DownloadsPage').then((page) => page.DownloadsPage)
const DownloadsPage = lazyPage(loadDownloadsPage)
const PlayRoute = lazyPage(() =>
  import('@/desktop/PlayPage/PlayPage').then((page) => page.PlayRoute),
)
const loadBrowserDownloadsHost = () =>
  import('@/browserDownloads/BrowserDownloadsHost').then((module) => module.BrowserDownloadsHost)
const BrowserDownloadsHost = lazyPage(loadBrowserDownloadsHost)
const loadBrowserPlayRoute = () =>
  import('@/browserDownloads/BrowserPlayPage/BrowserPlayPage').then((page) => page.BrowserPlayRoute)
const BrowserPlayRoute = lazyPage(loadBrowserPlayRoute)

/**
 * The chunks a browser that keeps downloads shows with no server: the frame, Downloads, a
 * download's player, the watch page that falls back to it, and Settings. The installed app has
 * its service worker keep them, though no visit may have opened them yet.
 */
const OFFLINE_PAGES = [
  loadAppShell,
  loadPlayerLayer,
  loadDownloadsPage,
  loadBrowserDownloadsHost,
  loadBrowserPlayRoute,
  loadWatchPage,
  loadSettingsPage,
] as const

/**
 * Has the service worker keep the offline pages, from the first download on. A browser with
 * nothing downloaded has no page to open with no server, and fetching the player's and the
 * watch page's chunks on every visit, the sign-in page's included, cost that visit its speed.
 */
const useKeepOfflinePages = (engine: BrowserDownloads | null): void => {
  useEffect(() => {
    if (engine === null) return undefined
    const kept = { isAsked: false }
    const keep = (downloads: readonly DownloadView[]): void => {
      if (kept.isAsked || downloads.length === 0) return
      kept.isAsked = true
      keepOfflinePages({ target: window, pages: OFFLINE_PAGES }).catch(() => undefined)
    }
    keep(engine.list())
    return engine.subscribe(({ downloads }) => keep(downloads))
  }, [engine])
}

// What Home stands in, outermost first: each is otherwise asked for only once the one around it draws.
const HOME_CHUNKS = [loadPlayerLayer, loadAppShell, loadHomePage] as const

const FetchHome = () => {
  usePrefetchQuery(heroQuery)
  usePrefetchQuery(homeInProgressQuery)
  useEffect(() => {
    // The route that draws a chunk asks for it again itself, and reports one that failed.
    Promise.all(HOME_CHUNKS.map((load) => load())).catch(() => undefined)
  }, [])
  return null
}

/**
 * Home's code and its first reads, all asked for as soon as the server answers the viewer, so
 * Home draws once with its titles rather than after a wait for each layer around it.
 */
const OpenHome = () => {
  const isServed = useIsServed()
  const { pathname } = useLocation()
  return isServed && pathname === APP_PATHS.home && <FetchHome />
}

/**
 * A download's player, where the downloads host keeps them: Raven's of a file main granted,
 * the browser's of one it keeps.
 */
const DOWNLOAD_PLAYERS = {
  [APP_HOSTS.desktop]: { path: DESKTOP_PATHS.play, Page: PlayRoute },
  [APP_HOSTS.browser]: { path: BROWSER_PLAY_PATH, Page: BrowserPlayRoute },
} as const satisfies Record<AppHostKind, { path: string; Page: ComponentType }>

// Raven's own part of the page, over every route: its downloads, its links, its updates.
const DesktopLayer = () => (
  <Suspense>
    <DesktopHost />
  </Suspense>
)

// A browser's downloads, over every route, where it keeps any.
const BrowserLayer = () => {
  const engine = useBrowserDownloads((state) => state.engine)
  return (
    engine !== null && (
      <Suspense>
        <BrowserDownloadsHost engine={engine} />
      </Suspense>
    )
  )
}

const HOST_LAYERS = {
  [APP_HOSTS.desktop]: DesktopLayer,
  [APP_HOSTS.browser]: BrowserLayer,
} as const satisfies Record<AppHostKind, ComponentType>

// The host's own part of the page.
const HostLayer = () => {
  const Layer = HOST_LAYERS[useAppHost().kind]
  return <Layer />
}

/**
 * Every page, behind the sign-in gate but the account pages and Get. The
 * browsing pages sit in one of two shells over the one player: Raven's own,
 * and the music mode's under `/music`, which shows the same album, artist,
 * playlist and Now Playing pages. Where the page keeps downloads, inside
 * Raven or in a browser that can, the frame adds Downloads and the host's
 * own part of the page runs over every route, and its player of a download.
 */
export const AppRoutes = () => {
  const host = useDownloadsHostOrNone()
  const engine = useBrowserDownloads((state) => state.engine)
  const player = host === null ? null : DOWNLOAD_PLAYERS[host.kind]

  useKeepOfflinePages(engine)
  return (
    <>
      <OpenHome />
      {/* While a page's chunk loads, the loader the gate shows while the account is read. */}
      <Suspense fallback={<LoadingScreen />}>
        <Routes>
          <Route element={<AuthGate />}>
            <Route element={<PlayerLayer />}>
              <Route element={<AppShell />}>
                <Route
                  index
                  element={
                    <Suspense fallback={<HomeSkeleton />}>
                      <HomePage />
                    </Suspense>
                  }
                />
                <Route path={APP_PATHS.libraries} element={<LibrariesPage />} />
                <Route path={APP_PATHS.library} element={<LibraryPage />} />
                <Route path={APP_PATHS.libraryHistory} element={<HistoryPage />} />
                <Route path={APP_PATHS.librarySection} element={<LibraryPage />} />
                <Route path={APP_PATHS.saga} element={<SagaPage />} />
                <Route path={STUDIO_PATHS.all} element={<StudiosPage />} />
                <Route path={APP_PATHS.movie} element={<MoviePage />} />
                <Route path={APP_PATHS.show} element={<ShowPage />} />
                <Route path={APP_PATHS.season} element={<SeasonPage />} />
                <Route path={APP_PATHS.episode} element={<EpisodePage />} />
                <Route path={APP_PATHS.person} element={<PersonPage />} />
                <Route path={APP_PATHS.album} element={<AlbumPage />} />
                <Route path={APP_PATHS.artist} element={<ArtistPage />} />
                <Route path={PLAYLIST_ROUTE} element={<PlaylistPage />} />
                <Route path={NOW_PLAYING_PATH} element={<NowPlayingPage />} />
                <Route path={APP_PATHS.binge} element={<BingePage />} />
                <Route path={APP_PATHS.continueWatching} element={<ContinueWatchingPage />} />
                <Route
                  path={APP_PATHS.comingSoon}
                  element={<ComingSoonPage tab={REQUESTS_PAGES.discover} />}
                />
                <Route
                  path={APP_PATHS.comingSoonPending}
                  element={<ComingSoonPage tab={REQUESTS_PAGES.pending} />}
                />
                <Route
                  path={APP_PATHS.comingSoonAdded}
                  element={<ComingSoonPage tab={REQUESTS_PAGES.added} />}
                />
                <Route
                  path={APP_PATHS.comingSoonEveryone}
                  element={<ComingSoonPage tab={REQUESTS_PAGES.everyone} />}
                />
                {Object.values(UPCOMING_SHELVES).map((shelf) => (
                  <Route
                    key={shelf}
                    path={comingSoonShelfPath(shelf)}
                    element={<UpcomingShelfPage key={shelf} shelf={shelf} />}
                  />
                ))}
                <Route path={APP_PATHS.comingSoonTitle} element={<UpcomingTitlePage />} />
                <Route path={APP_PATHS.requestsCheckout} element={<RequestsCheckoutPage />} />
                <Route path={APP_PATHS.favourites} element={<FavouritesPage />} />
                <Route path={APP_PATHS.history} element={<PlayHistoryPage />} />
                <Route path={APP_PATHS.everyonesHistory} element={<EveryonesHistoryPage />} />
                <Route path={APP_PATHS.streams} element={<StreamsPage />} />
                <Route path={APP_PATHS.reports} element={<BugReportsPage />} />
                <Route path={APP_PATHS.curate} element={<CuratePage />} />
                <Route path={APP_PATHS.notifications} element={<NotificationsPage />} />
                <Route path={APP_PATHS.settings} element={<SettingsPage />} />
                <Route path={APP_PATHS.admin} element={<AdminRedirect />} />
                <Route path={APP_PATHS.shortcuts} element={<ShortcutsPage />} />
                <Route path={APP_PATHS.design} element={<DesignPage />} />
                {host !== null && <Route path={DOWNLOADS_PATHS.page} element={<DownloadsPage />} />}
                <Route path={NOT_FOUND_ROUTE} element={<NotFoundPage />} />
              </Route>
              {/* A studio takes the whole screen, with none of the menus around it. */}
              <Route element={<StudioShell />}>
                <Route path={STUDIO_PATHS.studio} element={<StudioPage />} />
                <Route path={STUDIO_PATHS.libraryStudio} element={<LibraryStudioPage />} />
              </Route>
              <Route path={MUSIC_PATHS.root} element={<MusicShell />}>
                <Route index element={<MusicHomePage />} />
                {MUSIC_LIBRARY_ROUTES.map(({ path, section }) => (
                  <Route
                    key={section}
                    path={path}
                    element={<MusicLibraryPage section={section} />}
                  />
                ))}
                <Route path={MUSIC_PATHS.album} element={<AlbumPage />} />
                <Route path={MUSIC_PATHS.artist} element={<ArtistPage />} />
                <Route path={MUSIC_PATHS.playlist} element={<PlaylistPage />} />
                <Route path={MUSIC_PATHS.mix} element={<MixPage />} />
                <Route path={MUSIC_PATHS.nowPlaying} element={<NowPlayingPage />} />
                <Route path={MUSIC_PATHS.search} element={<MusicSearchPage />} />
                {!!host?.canKeepMusic && (
                  <Route path={DOWNLOADS_PATHS.musicPage} element={<DownloadsPage />} />
                )}
                <Route path={NOT_FOUND_ROUTE} element={<NotFoundPage />} />
              </Route>
            </Route>
            {/* The player takes the whole screen, outside the browsing frame, as a file Raven plays does. */}
            <Route path={APP_PATHS.watch} element={<WatchPage />} />
            {/* A TV's scanned code: behind the gate, which sends a signed-out phone to sign in and back. */}
            <Route path={APP_PATHS.link} element={<LinkPage />} />
            {player !== null && <Route path={player.path} element={<player.Page />} />}
          </Route>
          {/* So do the account pages, which sit outside the gate they serve, and the page to get raven from. */}
          <Route path={AUTH_ROUTES.signIn} element={<SignInPage />} />
          <Route path={AUTH_ROUTES.signUp} element={<SignUpPage />} />
          <Route path={AUTH_ROUTES.checkEmail} element={<CheckEmailPage />} />
          <Route path={AUTH_ROUTES.confirm} element={<ConfirmPage />} />
          <Route path={AUTH_ROUTES.forgot} element={<ForgotPasswordPage />} />
          <Route path={AUTH_ROUTES.reset} element={<ResetPasswordPage />} />
          <Route path={AUTH_ROUTES.pending} element={<PendingPage />} />
          <Route path={APP_PATHS.get} element={<GetPage />} />
        </Routes>
      </Suspense>
      {/* Over every page, the gate's own included, while the account is suspended. */}
      <SuspensionBanner />
      {/* Over any page, the player too: whatever sits in a locked library asks for the PIN. */}
      {/* Toasts outlast the page that raised them, as Report this error's does the player. */}
      <Toaster />
      <LogToasts />
      <HostLayer />
    </>
  )
}
