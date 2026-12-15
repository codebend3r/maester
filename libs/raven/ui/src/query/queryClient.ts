import { QueryClient } from '@tanstack/react-query'
import { isNotFoundError } from '@raven/core'

/**
 * How long a library's listing, or Home's shelves, stays cached once nothing
 * shows it, so going back to either draws its cards at once instead of from
 * a blank page.
 */
export const LISTING_GC_MS = 30 * 60_000

export const createQueryClient = (): QueryClient =>
  new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        refetchOnWindowFocus: true,
        // A 404 will not fix itself; anything else gets one more try.
        retry: (failures, error) => !isNotFoundError(error) && failures < 1,
      },
    },
  })

/**
 * Keys for the changes shown before the server answers. Changes under one
 * key go to the server one at a time and are read again together, so it
 * covers every change that reads again the same caches.
 */
export const mutationKeys = {
  // Any video's favourite: they all show in the same listings.
  favourite: ['favourite'],
  // Any show's or season's favourite: they all show on Favourites.
  itemFavourite: ['item-favourite'],
  // Any album's or artist's favourite: they all show in the same favourites.
  musicFavourite: ['music-favourite'],
  // Any rename or change of order of a playlist: the whole order is sent each time, so answers keep their order.
  playlist: ['playlist'],
  // Any mark as watched or unwatched: marks and their answers keep their order.
  watched: ['watched'],
  // Any library's pin: they all show in the libraries list and on home.
  pin: ['pin'],
  // Any change to the hero's lineup: the whole lineup is sent each time, so answers keep their order.
  heroCuration: ['hero-curation'],
  // Any account's access: they all show in the owner's list of members.
  members: ['members'],
  // Any library's place in the hero: they all show in the libraries list and in the hero.
  heroLibrary: ['hero-library'],
  // Any change to the libraries' order: the whole list is sent each time.
  libraryOrder: ['library-order'],
  // One library's sort, view or grouping, which only its page changes.
  libraryView: (libraryId: number) => ['library-view', libraryId],
  playbackSettings: ['settings', 'playback'],
  displaySettings: ['settings', 'display'],
} as const
