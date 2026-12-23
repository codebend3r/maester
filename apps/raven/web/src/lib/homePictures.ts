import type { SyntheticEvent } from 'react'
import { type HomePictureSection, usePictureMemory } from '@/stores/pictureMemory'

type PaintedHandler = (event: SyntheticEvent<HTMLImageElement>) => void

// An `img`'s `onLoad` that notes the file the browser picked for it as one of `section`'s.
export const notesPainted =
  (section: HomePictureSection): PaintedHandler =>
  ({ currentTarget }) =>
    usePictureMemory.getState().notePainted({
      section,
      src: currentTarget.currentSrc || currentTarget.src,
    })

/**
 * Asks for the pictures Home drew last time as the page opens, beside the sign-in and the lists
 * that would name them, so they are at hand once the cards are drawn. Each is the very file the
 * browser picked then, out of its cache unless it was let go of. Returns the pictures, so a test
 * reads what was asked for.
 */
export const fetchHomePictures = (): HTMLImageElement[] =>
  Object.values(usePictureMemory.getState().painted)
    .flat()
    .map((src) => {
      const image = new Image()
      image.decoding = 'async'
      image.src = src
      return image
    })
