import {
  ITEM_IMAGE_KINDS,
  type ItemDetails,
  type PosterEntry,
  artItemIdOf,
  picturesIn,
} from '@raven/core'

import { type Picture, type Pictures, pictureAt } from '@/queries/cards'

// The art of a show or film as its page names it: its title art, and its backdrop.
export type ShowArt = { logo: Picture | null; backdrop: Picture | null }

// The art of shows and films by item id, as `useShowArts` reads it.
export type ShowArts = ReadonlyMap<number, ShowArt>

type ShowArtOfProps = { entry: PosterEntry; arts: ShowArts }

// The art of the show or film a video belongs to; null for an unmatched video or art not read yet.
export const showArtOf = ({ entry, arts }: ShowArtOfProps): ShowArt | null => {
  // Not `entry.poster`: for an episode the server names its season, which has no art of its own.
  const { item } = entry.media
  return item === null ? null : (arts.get(artItemIdOf(item)) ?? null)
}

// The title art of the show or film a video belongs to, null where it has none or it is not read yet.
export const logoOf = ({ entry, arts }: ShowArtOfProps): Picture | null =>
  showArtOf({ entry, arts })?.logo ?? null

// The shows and films a list of videos belong to, whose art their cards wear.
export const showArtIdsOf = (entries: readonly PosterEntry[]): number[] =>
  entries.flatMap(({ media }) => (media.item === null ? [] : [artItemIdOf(media.item)]))

type ArtOfProps = { item: ItemDetails; pictures: Pictures }

type ArtPictureProps = {
  kind: typeof ITEM_IMAGE_KINDS.logo | typeof ITEM_IMAGE_KINDS.backdrop
  version: ItemDetails['logoVersion']
}

// One show's or film's title art and backdrop, each null where it has none.
const artOf = ({ item, pictures }: ArtOfProps): ShowArt => {
  const pictureOf = ({ kind, version }: ArtPictureProps) =>
    version === null
      ? null
      : pictureAt({
          uri: pictures.api.itemImageUrl({ id: item.id, kind, version }),
          headersFor: pictures.headersFor,
        })
  return {
    logo: pictureOf({ kind: ITEM_IMAGE_KINDS.logo, version: item.logoVersion }),
    backdrop: pictureOf({ kind: ITEM_IMAGE_KINDS.backdrop, version: item.backdropVersion }),
  }
}

type ShowArtsOfProps = {
  items: readonly ItemDetails[]
  // The library each is shown as, by item id; one not named wears the title's own art.
  libraries: ReadonlyMap<number, number>
  pictures: Pictures
}

// The art of each show or film, as the library it is shown as chose it.
export const showArtsOf = ({ items, libraries, pictures }: ShowArtsOfProps): ShowArts =>
  new Map(
    items.map((item) => {
      const libraryId = libraries.get(item.id) ?? null
      return [item.id, artOf({ item: picturesIn({ details: item, libraryId }), pictures })]
    }),
  )
