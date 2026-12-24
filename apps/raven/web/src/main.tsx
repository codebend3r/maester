import { isRavenDesktopBridge } from '@raven/core'
import { QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import '@fontsource/young-serif'
import '@fontsource-variable/instrument-sans/wdth.css'
// Shared primitives load before host components that override them.
import '@raven/ui/styles.css'
import { followActiveServer } from '@raven/ui'
import { activeServerId, configureStorage } from '@raven/ui/headless'
import { AppRoutes } from '@/AppRoutes'
import { API_ORIGIN } from '@/lib/apiOrigin'
import { api } from '@/lib/api'
import { applyStylesheets } from '@/lib/applyStylesheets'
import { APP_PATHS } from '@/lib/appPaths'
import { clearServerState } from '@/lib/clearAccountState'
import { CardLinks } from '@/components/CardLink/CardLink'
import { startBrowserDownloads } from '@/browserDownloads/start'
import { startDesktop } from '@/desktop/startDesktop'
import { fetchHomePictures } from '@/lib/homePictures'
import { startServiceWorker } from '@/lib/serviceWorker'
import { KeepActiveServer } from '@/lib/keepActiveServer'
import { KeepLibraryListings } from '@/lib/keepLibraryListings'
import { queryClient } from '@/lib/queryClient'
import { keepAuthConfigSaved, restoreAuthConfig } from '@/lib/savedAuthConfig'
import { PrefetchPlaybackSettings } from '@/lib/prefetchPlaybackSettings'
import { StartAuthSession } from '@/lib/startAuthSession'
import { usePictureMemory } from '@/stores/pictureMemory'
import { followTheme } from '@/stores/theme'
import { APP_HOSTS, appHostOf, useAppHostStore } from '@/stores/appHost'

followTheme()
followActiveServer({ queryClient, apiOrigin: API_ORIGIN, onSwitch: clearServerState })
restoreAuthConfig({ storage: window.localStorage, queryClient })
keepAuthConfigSaved({ storage: window.localStorage, queryClient })
const appHost = appHostOf({ isDesktop: isRavenDesktopBridge(window.ravenDesktop) })
useAppHostStore.setState({ host: appHost })
startDesktop({ bridge: window.ravenDesktop, root: document.documentElement, target: window })
startBrowserDownloads({
  target: window,
  api,
  isDesktop: appHost.kind === APP_HOSTS.desktop,
})
startServiceWorker({
  target: window,
  isProduction: import.meta.env.PROD,
  isDesktop: appHost.kind === APP_HOSTS.desktop,
})
await Promise.all([
  configureStorage({ storage: window.localStorage }),
  applyStylesheets({ root: document }),
])
usePictureMemory.getState().followServer({ serverId: activeServerId() })
if (window.location.pathname === APP_PATHS.home) fetchHomePictures()
const rootElement = document.getElementById('root')

if (rootElement) {
  createRoot(rootElement).render(
    <StrictMode>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <StartAuthSession>
            <KeepActiveServer />
            <PrefetchPlaybackSettings>
              <KeepLibraryListings>
                <CardLinks>
                  <AppRoutes />
                </CardLinks>
              </KeepLibraryListings>
            </PrefetchPlaybackSettings>
          </StartAuthSession>
        </BrowserRouter>
      </QueryClientProvider>
    </StrictMode>,
  )
}
