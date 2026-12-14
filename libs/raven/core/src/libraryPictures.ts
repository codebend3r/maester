import {
  type ChoosableImageKind,
  ITEM_IMAGE_KINDS,
  ITEM_TYPES,
  type ItemDetails,
  type PictureItemType,
  type SeasonSummary,
} from '@/contract'

// What Edit images chooses for each title: a movie and a show alike a poster, a backdrop and a logo; a season, its poster alone.
export const CHOOSABLE_KINDS_OF = {
  [ITEM_TYPES.movie]: [ITEM_IMAGE_KINDS.poster, ITEM_IMAGE_KINDS.backdrop, ITEM_IMAGE_KINDS.logo],
  [ITEM_TYPES.show]: [ITEM_IMAGE_KINDS.poster, ITEM_IMAGE_KINDS.backdrop, ITEM_IMAGE_KINDS.logo],
  [ITEM_TYPES.season]: [ITEM_IMAGE_KINDS.poster],
} as const satisfies Record<PictureItemType, readonly ChoosableImageKind[]>

type PicturesInProps = {
  details: ItemDetails
  // The library the page shows the item as; null for none.
  libraryId: number | null
}

/**
 * An item's page as `libraryId` shows it: with the poster, backdrop and
 * logo chosen there, since Edit images chooses them for one library alone.
 * A library the item has no pictures listed for, or none, leaves its own.
 */
export const picturesIn = ({ details, libraryId }: PicturesInProps): ItemDetails => {
  const pictures =
    (details.libraryPictures ?? []).find((entry) => entry.libraryId === libraryId) ?? null
  if (!pictures) return details
  return {
    ...details,
    posterVersion: pictures.posterVersion,
    backdropVersion: pictures.backdropVersion,
    logoVersion: pictures.logoVersion,
  }
}

type SeasonPosterInProps = {
  season: SeasonSummary
  // The library the show's page shows it as; null for none.
  libraryId: number | null
}

// A season's card as `libraryId` shows it, with the poster Edit images chose there.
export const seasonPosterIn = ({ season, libraryId }: SeasonPosterInProps): SeasonSummary => {
  const poster =
    (season.libraryPosters ?? []).find((entry) => entry.libraryId === libraryId) ?? null
  if (!poster) return season
  return { ...season, posterVersion: poster.posterVersion }
}
