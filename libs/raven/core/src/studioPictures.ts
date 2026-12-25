import type { StudioTitles } from '@/contract'
import { studioItems } from '@/studios'

// How many posters stand behind a studio none of whose titles has a backdrop.
const PANELS = 3

export const STUDIO_ART_KINDS = { backdrop: 'backdrop', posters: 'posters' } as const

// A picture of an item, by the version that names it.
export type StudioPicture = { id: number; version: string }

// The pictures behind a studio's logo, side by side: one backdrop, or a few posters; none for a studio with neither.
export type StudioArt = {
  kind: (typeof STUDIO_ART_KINDS)[keyof typeof STUDIO_ART_KINDS]
  pictures: StudioPicture[]
}

/**
 * What stands behind a studio's logo: the backdrop of its newest show with one, else of its newest
 * movie, else the posters of its first few titles.
 */
export const studioArt = (titles: StudioTitles): StudioArt => {
  const items = studioItems(titles)
  const backdrops = items.flatMap(({ id, backdropVersion }) =>
    backdropVersion === null ? [] : [{ id, version: backdropVersion }],
  )
  if (backdrops.length > 0) {
    return { kind: STUDIO_ART_KINDS.backdrop, pictures: backdrops.slice(0, 1) }
  }
  const posters = items.flatMap(({ id, posterVersion }) =>
    posterVersion === null ? [] : [{ id, version: posterVersion }],
  )
  return { kind: STUDIO_ART_KINDS.posters, pictures: posters.slice(0, PANELS) }
}

// The most room a logo may take.
export type StudioLogoBox = { width: number; height: number }

type StudioLogoSizeProps = { aspect: number; box: StudioLogoBox }

// How much of its box a logo covers when neither side holds it back, so wide and tall ones weigh the same.
const LOGO_COVER = 0.6

/**
 * How large to draw a logo `aspect` times as wide as it is tall: the same area for every one, as
 * far as the box lets it, so a long wordmark does not dwarf a round badge.
 */
export const studioLogoSize = ({ aspect, box }: StudioLogoSizeProps): StudioLogoBox => {
  const height = Math.min(
    Math.sqrt((box.width * box.height * LOGO_COVER) / aspect),
    box.height,
    box.width / aspect,
  )
  return { width: height * aspect, height }
}

type StudioWordSizeProps = { name: string; width: number }

// How wide a letter of a studio's name is, by its size, at the wide end so a word of wide ones still fits.
export const STUDIO_LETTER_WIDTH = 0.62

// The largest a studio's name is set, in its logo's place `width` wide, with its longest word whole on one line.
export const studioWordSize = ({ name, width }: StudioWordSizeProps): number => {
  const longest = Math.max(...name.split(/[\s-]+/u).map((word) => word.length))
  return width / (longest * STUDIO_LETTER_WIDTH)
}
