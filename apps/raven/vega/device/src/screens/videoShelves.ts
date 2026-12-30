import {
  HOME_SHELF_TYPES,
  type HomeShelf,
  type Library,
  isMusicLibrary,
  withLibraries,
} from '@raven/core'

type VideoShelf = { shelf: HomeShelf; title: string }

// How many cards a shelf holds, so one with nothing in it is left out.
const cardCountOf = (shelf: HomeShelf): number =>
  shelf.type === HOME_SHELF_TYPES.media ? shelf.media.length : shelf.shows.length

type VideoShelvesOfProps = { shelves: readonly HomeShelf[]; libraries: readonly Library[] }

/**
 * The shelves Home and Search draw, each under its library's name: music waits for Vega's music
 * pages, so a music library's tracks never show as videos, and an empty shelf is left out.
 */
export const videoShelvesOf = ({ shelves, libraries }: VideoShelvesOfProps): VideoShelf[] =>
  withLibraries({ shelves, libraries }).flatMap(({ shelf, library }) =>
    isMusicLibrary(library) || cardCountOf(shelf) === 0 ? [] : [{ shelf, title: library.name }],
  )
