import type { App, Session } from 'electron'
import { ELECTRON_EVENTS } from '@/electronEvents'
import { isPermissionAllowed } from '@/permissions'

// The schemes a link may open in the browser by.
const WEB_PROTOCOLS = { http: 'http:', https: 'https:' } as const

// What Electron's `setWindowOpenHandler` is answered: no new window, ever.
export const WINDOW_OPEN_ACTIONS = { deny: 'deny' } as const

type WindowOpen = { action: typeof WINDOW_OPEN_ACTIONS.deny; shouldOpenExternally: boolean }

type Navigation = { isAllowed: boolean; shouldOpenExternally: boolean }

export type PageGuards = {
  // The web host's own page, with no credentials in the address.
  isPageUrl: (url: string) => boolean
  // Whether an IPC message came from a frame on the page.
  isTrustedSender: (frameUrl: string | null | undefined) => boolean
  // A link the page opens in a new tab goes to the browser when it is a web address elsewhere.
  windowOpenFor: (url: string) => WindowOpen
  // The window stays on the page; a web address anywhere else opens in the browser instead.
  navigationFor: (url: string) => Navigation
}

const parse = (url: string): URL | null => (URL.canParse(url) ? new URL(url) : null)

const isWebAddress = (url: string): boolean => {
  const protocol = parse(url)?.protocol ?? ''
  return protocol === WEB_PROTOCOLS.http || protocol === WEB_PROTOCOLS.https
}

type PageGuardsProps = { pageOrigin: string }

// What keeps a desktop app's window on its loopback page, `pageOrigin`.
export const pageGuards = ({ pageOrigin }: PageGuardsProps): PageGuards => {
  const isPageUrl = (url: string): boolean => {
    const parsed = parse(url)
    if (parsed === null) return false
    return parsed.origin === pageOrigin && parsed.username === '' && parsed.password === ''
  }
  const isElsewhere = (url: string): boolean => isWebAddress(url) && !isPageUrl(url)
  return {
    isPageUrl,
    isTrustedSender: (frameUrl) => !!frameUrl && isPageUrl(frameUrl),
    windowOpenFor: (url) => ({
      action: WINDOW_OPEN_ACTIONS.deny,
      shouldOpenExternally: isElsewhere(url),
    }),
    navigationFor: (url) => {
      if (isPageUrl(url)) return { isAllowed: true, shouldOpenExternally: false }
      return { isAllowed: false, shouldOpenExternally: isElsewhere(url) }
    },
  }
}

type SecureContentsProps = {
  app: Pick<App, 'on'>
  session: Pick<Session, 'setPermissionRequestHandler' | 'setPermissionCheckHandler'>
  guards: Pick<PageGuards, 'navigationFor' | 'windowOpenFor'>
  // Opens a web address in the browser, as `shell.openExternal` does, warning when it cannot.
  openExternally: (url: string) => void
}

type KeepOnPageProps = { url: string; preventDefault: () => void }

/**
 * Every web contents: only the permissions its page needs (the camera alone among them), no
 * webview, and a navigation stays on the page or goes to the browser.
 */
export const secureContents = ({
  app,
  session,
  guards,
  openExternally,
}: SecureContentsProps): void => {
  session.setPermissionRequestHandler((_contents, permission, callback, details) => {
    const mediaTypes = 'mediaTypes' in details ? (details.mediaTypes ?? []) : []
    callback(isPermissionAllowed({ permission, mediaTypes }))
  })
  session.setPermissionCheckHandler((_contents, permission, _origin, details) =>
    isPermissionAllowed({
      permission,
      mediaTypes: details.mediaType === undefined ? [] : [details.mediaType],
    }),
  )

  // A navigation, or a redirect on the way to one, stays on the page or goes to the browser.
  const keepOnPage = (event: KeepOnPageProps): void => {
    const decision = guards.navigationFor(event.url)
    if (decision.isAllowed) return
    event.preventDefault()
    if (decision.shouldOpenExternally) openExternally(event.url)
  }

  app.on(ELECTRON_EVENTS.webContentsCreated, (_event, contents) => {
    contents.on(ELECTRON_EVENTS.willNavigate, keepOnPage)
    contents.on(ELECTRON_EVENTS.willRedirect, keepOnPage)
    contents.on(ELECTRON_EVENTS.willAttachWebview, (event) => event.preventDefault())
    contents.setWindowOpenHandler(({ url }) => {
      const decision = guards.windowOpenFor(url)
      if (decision.shouldOpenExternally) openExternally(url)
      return { action: decision.action }
    })
  })
}
