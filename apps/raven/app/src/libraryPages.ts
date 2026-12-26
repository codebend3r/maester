import { STUDIOS_TAB } from '@raven/core'

/**
 * A library's pages, the web's tabs in the web's order: all of it, its listing sorted, laid out
 * and searched, what is being watched in it, for picking up where one left off, its favourites,
 * what of it is on this device while anything is, in a movie library its sagas, the studios behind
 * its titles, and what was finished in it most recently.
 */
export const LIBRARY_PAGES = {
  library: 'library',
  continue: 'continue',
  favourites: 'favourites',
  downloads: 'downloads',
  sagas: 'sagas',
  studios: STUDIOS_TAB,
  finished: 'finished',
} as const

export type LibraryPage = (typeof LIBRARY_PAGES)[keyof typeof LIBRARY_PAGES]

export const isLibraryPage = (value: unknown): value is LibraryPage =>
  Object.values(LIBRARY_PAGES).some((page) => page === value)
