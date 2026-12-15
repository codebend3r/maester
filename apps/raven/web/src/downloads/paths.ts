import { DESKTOP_PATHS, isPagePath, object, oneOf, PAGE_PATHS } from '@raven/core'
import { matchPath } from 'react-router-dom'
import { BROWSER_PLAY_PATH } from '@/browserDownloads/paths'
import { isMusicPath } from '@/lib/music'
import { MUSIC_PATHS } from '@/lib/musicPaths'

// Where the downloads are listed, whoever keeps them: in Raven's own frame and the music mode's.
export const DOWNLOADS_PATHS = {
  page: DESKTOP_PATHS.downloads,
  musicPage: MUSIC_PATHS.downloads,
} as const

type IsOfflinePageProps = {
  pathname: string
  // The route patterns the downloads host shows with no server.
  pages: readonly string[]
}

export const isOfflinePage = ({ pathname, pages }: IsOfflinePageProps): boolean =>
  pages.some((pattern) => matchPath(pattern, pathname) !== null)

// Raven's player of a file it granted, and the browser's of a download it keeps.
const FILE_PLAYERS = [DESKTOP_PATHS.play, BROWSER_PLAY_PATH] as const

// Whether a download is playing: a page that needs neither server nor account.
export const isFilePlaying = (pathname: string): boolean =>
  FILE_PLAYERS.some((pattern) => matchPath(pattern, pathname) !== null)

// Whether a video is on screen, so the next one replaces it in history rather than stacking.
export const isPlaying = (pathname: string): boolean =>
  isFilePlaying(pathname) || matchPath(`${PAGE_PATHS.watch}/:id`, pathname) !== null

// The Downloads page in each mode: its own, and the music mode's.
const DOWNLOADS_PAGES = [DOWNLOADS_PATHS.page, DOWNLOADS_PATHS.musicPage] as const

export const isDownloadsPage = oneOf(DOWNLOADS_PAGES)

export type DownloadsPage = (typeof DOWNLOADS_PAGES)[number]

// The Downloads page of the mode `pathname` is in: the music mode's under `/music`, Raven's elsewhere.
export const downloadsPageFor = (pathname: string): DownloadsPage =>
  isMusicPath(pathname) ? DOWNLOADS_PATHS.musicPage : DOWNLOADS_PATHS.page

const isPlayOrigin = object({ from: isDownloadsPage })

type PlayOriginForProps = { state: unknown; pathname: string }

/**
 * The Downloads a file playing goes back to, from the route state that opened it: kept from a
 * file that was playing, else the one of the mode the opening page was in.
 */
export const playOriginFor = ({ state, pathname }: PlayOriginForProps): DownloadsPage =>
  isPlayOrigin(state) ? state.from : downloadsPageFor(pathname)

const isOfflineReturn = object({ returnTo: isPagePath })

// The route state of the offline redirect: the page asked for, to go back to once the server answers.
export const offlineReturnOf = (returnTo: string) => ({ returnTo })

// The page the offline redirect left, from the route state it put on Downloads; null for any other.
export const offlineReturnIn = (state: unknown): string | null =>
  isOfflineReturn(state) ? state.returnTo : null
