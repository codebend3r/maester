import { type Pictures, picturesFor } from '@raven/wren-data'
import { api } from '@/lib/api'

// A picture to draw: its address on the page's own origin, which the session's cookie opens.
export type Cover = { src: string }

const COVERS = picturesFor({ api, pictureAt: (src): Cover => ({ src }) })

/**
 * Raven's pictures, as the apps' `useCovers` hands them out: an album's cover, a track's (its
 * album's) and an artist's photo, each null while the server has none. A browser asks for them
 * as plain `<img>` addresses, so there are no headers to wait for.
 */
export const useCovers = (): Pictures<Cover> => COVERS

// One of the pictures `useCovers` hands out: an album's cover by its id and version.
export type CoverOf = Pictures<Cover>['coverOf']
