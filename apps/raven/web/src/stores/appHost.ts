import { create } from 'zustand'
import { devtools } from 'zustand/middleware'

// What the page runs in: Raven's own window, or a browser's tab.
export const APP_HOSTS = { desktop: 'desktop', browser: 'browser' } as const

export type AppHostKind = (typeof APP_HOSTS)[keyof typeof APP_HOSTS]

/**
 * What the page's host lets it do, so a page reads a fact rather than asking which host it is.
 * What differs only in words or parts is a map keyed by `kind`.
 */
export type AppHost = {
  kind: AppHostKind
  // A title can be handed to Raven on this computer: from a browser, never from Raven itself.
  canHandOffToRaven: boolean
  // The player has Video Info (mpv's), which the Shortcuts page lists a key for.
  canShowStats: boolean
  // The window has no title bar of its own, so the page draws the strip it is dragged by.
  shouldDrawDragStrip: boolean
  // A link the system browser opens, Last.fm's included, finishes there and not in this window.
  shouldOpenLinksElsewhere: boolean
  // A play link for the title on screen starts a new player, where it says to start.
  shouldReplayPlayLinks: boolean
  // Sign-in shows a code a signed-in phone scans to sign this computer in, as a TV's does.
  canSignInByCode: boolean
}

export const APP_HOST_OF = {
  [APP_HOSTS.desktop]: {
    kind: APP_HOSTS.desktop,
    canHandOffToRaven: false,
    canShowStats: true,
    shouldDrawDragStrip: true,
    shouldOpenLinksElsewhere: true,
    shouldReplayPlayLinks: true,
    canSignInByCode: true,
  },
  [APP_HOSTS.browser]: {
    kind: APP_HOSTS.browser,
    canHandOffToRaven: true,
    canShowStats: false,
    shouldDrawDragStrip: false,
    shouldOpenLinksElsewhere: false,
    shouldReplayPlayLinks: false,
    canSignInByCode: false,
  },
} as const satisfies Record<AppHostKind, AppHost>

type AppHostState = {
  // Set once before the first render, from whether Raven's bridge is there.
  host: AppHost
}

export const useAppHostStore = create<AppHostState>()(
  devtools((): AppHostState => ({ host: APP_HOST_OF[APP_HOSTS.browser] }), {
    name: 'raven/appHost',
  }),
)

// The page's host and what it lets the page do.
export const useAppHost = (): AppHost => useAppHostStore((state) => state.host)

type HostOfProps = { isDesktop: boolean }

// The host for a page that is, or is not, inside Raven.
export const appHostOf = ({ isDesktop }: HostOfProps): AppHost =>
  APP_HOST_OF[isDesktop ? APP_HOSTS.desktop : APP_HOSTS.browser]
