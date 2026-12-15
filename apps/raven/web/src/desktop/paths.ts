import { DESKTOP_PATHS, PAGE_PATHS } from '@raven/core'
import { generatePath } from 'react-router-dom'
import { DOWNLOADS_PATHS } from '@/downloads/paths'

// A download playing, by the id main granted for its file.
export const playPathOf = (fileId: string): string => generatePath(DESKTOP_PATHS.play, { fileId })

// What Raven shows while its server cannot be reached: nothing that needs the server.
export const DESKTOP_OFFLINE_PAGES = [
  DOWNLOADS_PATHS.page,
  DOWNLOADS_PATHS.musicPage,
  DESKTOP_PATHS.play,
  PAGE_PATHS.settings,
] as const
