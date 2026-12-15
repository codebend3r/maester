import { afterEach } from 'bun:test'
import { cleanup } from '@testing-library/react'
import '@testing-library/jest-dom'
import {
  configureStorage,
  useActiveServer,
  usePlayerPrefs,
  usePlayerServices,
} from '@raven/ui/headless'
import { useMediaOrigin, useToasts } from '@raven/ui'
import { queryClient } from '@/lib/queryClient'
import { useAuthSession } from '@/stores/authSession'
import { useBrowserDownloads } from '@/stores/browserDownloads'
import { useCardLinks } from '@/stores/cardLinks'
import { useDesktopBridge } from '@/stores/desktop'
import { useAppHostStore } from '@/stores/appHost'
import { useDownloadAsk } from '@/stores/downloadAsk'
import { useDownloadNotes } from '@/stores/downloadNotes'
import { useDownloadPreparing } from '@/stores/downloadPreparing'
import { useDownloadsHostStore } from '@/stores/downloadsHost'
import { useLibraryViews } from '@/stores/libraryViews'
import { useSeasonView } from '@/stores/seasonView'
import { useSelectionScopes } from '@/stores/selectionScope'
import { useServerReach } from '@/stores/serverReach'
import { useSideMenu } from '@/stores/sideMenu'
import { useTheme } from '@/stores/theme'
import { useWindowChrome } from '@/stores/windowChrome'
import { failOnActWarnings, listenForActWarnings, settleAsyncHelpers } from '@tooling/web/act'
import { resetBrowserSupport } from '@/test/canPlay'
import { FakeEventSource } from '@/test/eventSource'
import { pacePolls, resetPolls } from '@/test/polls'

pacePolls()
settleAsyncHelpers()
listenForActWarnings()
await configureStorage({ storage: window.localStorage })

const initialAuthSession = useAuthSession.getInitialState()
const initialBrowserDownloads = useBrowserDownloads.getInitialState()
const initialPrefs = usePlayerPrefs.getInitialState()
const initialActiveServer = useActiveServer.getInitialState()
const initialMediaOrigin = useMediaOrigin.getInitialState()
const initialPlayerServices = usePlayerServices.getInitialState()
const initialSideMenu = useSideMenu.getInitialState()
const initialTheme = useTheme.getInitialState()
const initialCardLinks = useCardLinks.getInitialState()
const initialSelectionScopes = useSelectionScopes.getInitialState()
const initialDesktopBridge = useDesktopBridge.getInitialState()
const initialAppHost = useAppHostStore.getInitialState()
const initialDownloadAsk = useDownloadAsk.getInitialState()
const initialDownloadNotes = useDownloadNotes.getInitialState()
const initialDownloadPreparing = useDownloadPreparing.getInitialState()
const initialDownloadsHost = useDownloadsHostStore.getInitialState()
const initialServerReach = useServerReach.getInitialState()
const initialLibraryViews = useLibraryViews.getInitialState()
const initialToasts = useToasts.getInitialState()
const initialSeasonView = useSeasonView.getInitialState()
const initialWindowChrome = useWindowChrome.getInitialState()

/**
 * Bun test does not unmount between tests the way vitest globals do. The
 * stores reset after the unmount, or a store still subscribed to redraws
 * outside act(). A test file's own afterEach runs before this one, so one
 * that resets its api spies calls cleanup() first: a page still mounted
 * would refetch from a spy that now answers undefined.
 */
afterEach(() => {
  cleanup()
  queryClient.clear()
  useAuthSession.setState(initialAuthSession, true)
  useBrowserDownloads.setState(initialBrowserDownloads, true)
  usePlayerPrefs.setState(initialPrefs, true)
  useActiveServer.setState(initialActiveServer, true)
  useMediaOrigin.setState(initialMediaOrigin, true)
  usePlayerServices.setState(initialPlayerServices, true)
  useSideMenu.setState(initialSideMenu, true)
  useTheme.setState(initialTheme, true)
  useCardLinks.setState(initialCardLinks, true)
  useSelectionScopes.setState(initialSelectionScopes, true)
  useDesktopBridge.setState(initialDesktopBridge, true)
  useAppHostStore.setState(initialAppHost, true)
  useDownloadAsk.setState(initialDownloadAsk, true)
  useDownloadNotes.setState(initialDownloadNotes, true)
  useDownloadPreparing.setState(initialDownloadPreparing, true)
  useDownloadsHostStore.setState(initialDownloadsHost, true)
  useServerReach.setState(initialServerReach, true)
  useLibraryViews.setState(initialLibraryViews, true)
  useToasts.setState(initialToasts, true)
  useSeasonView.setState(initialSeasonView, true)
  useWindowChrome.setState(initialWindowChrome, true)
  delete document.documentElement.dataset.desktop
  resetBrowserSupport()
  FakeEventSource.opened = []
  resetPolls()
  failOnActWarnings()
})
