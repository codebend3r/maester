import { readFile, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { join } from 'node:path'
import { WREN_HOST_PORT, WREN_PAGE_ORIGIN } from '@raven/wren'
import { DEFAULT_SERVER_ORIGIN, isServerOrigin } from '@raven/core'
import { BrowserWindow, Menu, app, dialog, screen, session, shell } from 'electron'
import {
  ELECTRON_EVENTS,
  LOOPBACK_ADDRESSES,
  type SavedBounds,
  createNodeTimers,
  errorText,
  hookOf,
  isPortTaken,
  isSavedBounds,
  listenWebHost,
  placeWindow,
  secureContents,
  serverOriginFrom,
  webRootFor,
} from '@shared/desktop'
import { APP_ICON, WEB_DIST } from '@/build/forgeOptions'
import { DESKTOP_COPY, PRODUCT_NAME } from '@/main/copy'
import { WEB_SITE, menuTemplate } from '@/main/menu'
import { PAGE_GUARDS } from '@/main/security'
import { TEST_HOOKS } from '@/main/testHooks'
import { createWrenHostHandler } from '@/main/webHost'
import { FIRST_SIZE, MIN_SIZE, WINDOW_FILE } from '@/main/windowState'

// Wren's Night, so the window never flashes white before the page paints.
const NIGHT = '#101816'

const warn = (message: string): void => console.warn(message)

// The main process's own notes go to stderr beside its warnings, where Console.app and a terminal read them.
const info = (message: string): void => console.warn(message)

const openInBrowser = (url: string): void => {
  shell.openExternal(url).catch((error: unknown) => {
    warn(`Wren could not open a link in the browser. ${errorText(error)}`)
  })
}

const windowFile = (): string => join(app.getPath('userData'), WINDOW_FILE)

const readSavedBounds = (): Promise<SavedBounds | null> =>
  readFile(windowFile(), 'utf8').then(
    (text) => {
      const saved: unknown = JSON.parse(text)
      return isSavedBounds(saved) ? saved : null
    },
    () => null,
  )

const saveBounds = (bounds: SavedBounds): void => {
  writeFile(windowFile(), JSON.stringify(bounds)).catch((error: unknown) => {
    warn(`Wren could not keep where its window is. ${errorText(error)}`)
  })
}

// Whether Wren is quitting, so closing the window quits rather than hides it.
const quitting = { isQuitting: false }

/**
 * The one window, where it was last, loading the page. Closing it hides it, as the Music app's
 * does, so the queue keeps playing; Quit, or the Dock's, ends Wren.
 */
const openWindow = async (): Promise<BrowserWindow> => {
  const bounds = placeWindow({
    saved: await readSavedBounds(),
    displays: screen.getAllDisplays(),
    primary: screen.getPrimaryDisplay(),
    size: FIRST_SIZE,
  })
  const window = new BrowserWindow({
    ...bounds,
    minWidth: MIN_SIZE.width,
    minHeight: MIN_SIZE.height,
    show: false,
    backgroundColor: NIGHT,
    title: DESKTOP_COPY.title,
    webPreferences: {
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webviewTag: false,
      spellcheck: false,
      // The queue's timers and its next song must not wait while the window is hidden.
      backgroundThrottling: false,
    },
  })
  window.once(ELECTRON_EVENTS.readyToShow, () => window.show())

  const remember = (): void => {
    if (window.isFullScreen() || window.isMaximized() || window.isMinimized()) return
    const current = window.getBounds()
    saveBounds({ ...current, displayId: screen.getDisplayMatching(current).id })
  }
  window.on(ELECTRON_EVENTS.moved, remember)
  window.on(ELECTRON_EVENTS.resize, remember)
  window.on(ELECTRON_EVENTS.close, (event) => {
    if (quitting.isQuitting) return
    event.preventDefault()
    window.hide()
  })

  window.loadURL(`${WREN_PAGE_ORIGIN}/`).catch((error: unknown) => {
    warn(`Wren could not load its page. ${errorText(error)}`)
  })
  return window
}

/**
 * Serves the web app from the loopback web host with `/api` passed on to raven. A custom scheme
 * cannot hold it: Chromium keeps no `document.cookie` there, where the page's Supabase session
 * lives. The port is fixed, so when another app holds it Wren says so and quits rather than move
 * the page to an origin with none of its sign-in or settings.
 */
const startWebHost = async (): Promise<void> => {
  const serverOrigin = serverOriginFrom({
    isPackaged: app.isPackaged,
    built: process.env.WREN_DESKTOP_SERVER_ORIGIN,
    env: process.env,
    name: TEST_HOOKS.serverOrigin,
    appName: PRODUCT_NAME,
    defaultOrigin: DEFAULT_SERVER_ORIGIN,
    isOrigin: isServerOrigin,
    warn,
  })
  const handler = createWrenHostHandler({
    root: webRootFor({
      isPackaged: app.isPackaged,
      appPath: app.getAppPath(),
      resourcesPath: process.resourcesPath,
      webDist: WEB_DIST,
    }),
    serverOrigin,
    readFile: (path) => readFile(path),
    timers: createNodeTimers(),
    warn,
    info,
  })
  try {
    await listenWebHost({
      createServer: (listener) => createServer(listener),
      handler,
      port: WREN_HOST_PORT,
      addresses: LOOPBACK_ADDRESSES,
      warn,
    })
  } catch (error) {
    const text = isPortTaken(error)
      ? DESKTOP_COPY.portTaken
      : DESKTOP_COPY.cannotServe(errorText(error))
    dialog.showErrorBox(DESKTOP_COPY.cannotOpen, text)
    throw error
  }
  info(`Wren serves ${WREN_PAGE_ORIGIN}, /api goes to ${serverOrigin}`)
}

const start = async (): Promise<void> => {
  await app.whenReady()
  if (!app.isPackaged) app.dock?.setIcon(join(app.getAppPath(), `${APP_ICON}.png`))
  secureContents({
    app,
    session: session.defaultSession,
    guards: PAGE_GUARDS,
    openExternally: openInBrowser,
  })
  await startWebHost()
  const window = await openWindow()
  const showWindow = (): void => {
    if (window.isMinimized()) window.restore()
    window.show()
    window.focus()
  }
  Menu.setApplicationMenu(
    Menu.buildFromTemplate(
      menuTemplate({
        isPackaged: app.isPackaged,
        showWindow,
        openWebSite: () => openInBrowser(WEB_SITE),
      }),
    ),
  )
  app.on(ELECTRON_EVENTS.activate, showWindow)
  app.on(ELECTRON_EVENTS.secondInstance, showWindow)
}

app.setName(PRODUCT_NAME)
// Before the single instance lock, which is keyed by the userData directory.
const userData = hookOf({ isPackaged: app.isPackaged, env: process.env, name: TEST_HOOKS.userData })
if (userData !== '') app.setPath('userData', userData)
app.on(ELECTRON_EVENTS.beforeQuit, () => {
  quitting.isQuitting = true
})
// The window hides rather than closes, so this fires only on the way out.
app.on(ELECTRON_EVENTS.windowAllClosed, () => app.quit())

if (app.requestSingleInstanceLock()) {
  start().catch((error: unknown) => {
    warn(`Wren could not start. ${errorText(error)}`)
    app.exit(1)
  })
} else {
  app.quit()
}
