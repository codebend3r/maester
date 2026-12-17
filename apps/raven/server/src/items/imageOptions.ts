import {
  type ChoosableImageKind,
  IMAGE_SOURCES,
  type ImageOption,
  ITEM_IMAGE_KINDS,
  type ItemImageOptions,
} from '@raven/core'
import { type CardImage, type CardPlace, cardOfKind } from '@/metadata/cardImages'
import {
  type ImageRef,
  type ItemImagesRepository,
  STORED_IMAGE_SOURCES,
} from '@/metadata/itemImagesRepository'
import type { TmdbImages } from '@/metadata/tmdbShapes'

// What TMDB offers for an item it was not asked about: a made-up one, or with no token.
export const NO_TMDB_IMAGES: TmdbImages = { poster: [], backdrop: [], logo: [] }

type ImageOptionsOfProps = {
  itemId: number
  // The library whose cards' pictures are being chosen.
  libraryId: number
  // The split card whose cover is being chosen; null for the title's own pictures.
  card: CardPlace | null
  stored: Pick<ItemImagesRepository, 'image' | 'imageFrom' | 'cards'>
  fetched: TmdbImages
}

// What a split card holds of its own for Edit images: the cover it shows, and the poster beside its files.
type CardPictures = { current: CardImage | null; local: string | null }

const NO_CARD_PICTURES: CardPictures = { current: null, local: null }

// A picture that is a file beside the media: the title's, or one split card's own.
const isBeside = (image: ImageRef | null): boolean =>
  image?.source === STORED_IMAGE_SOURCES.local || image?.source === STORED_IMAGE_SOURCES.card

/**
 * Edit images: every poster, backdrop and logo a movie or show could show,
 * the one beside the media first, then TMDB's, with the one `libraryId`
 * shows marked. For a split `card` the posters are that card's: the one
 * beside its own files stands in for the title's, and the one marked is the
 * cover the card shows. Backdrops and logos stay the title's.
 */
export const imageOptionsOf = ({
  itemId,
  libraryId,
  card,
  stored,
  fetched,
}: ImageOptionsOfProps): ItemImageOptions => {
  const options = (kind: ChoosableImageKind): ImageOption[] => {
    const ofKind = cardOfKind({ card, kind })
    const ofCard =
      ofKind == null
        ? NO_CARD_PICTURES
        : {
            current: stored.cards.image(ofKind),
            local: stored.cards.imageFrom({ ...ofKind, source: STORED_IMAGE_SOURCES.card }),
          }
    const current = ofCard.current ?? stored.image({ itemId, kind, libraryId })
    const local =
      ofCard.local ?? stored.imageFrom({ itemId, kind, source: STORED_IMAGE_SOURCES.local })
    const own = stored.imageFrom({ itemId, kind, source: STORED_IMAGE_SOURCES.tmdb })
    const tmdb = fetched[kind]
    // TMDB's own choice is offered even when the images call left it out.
    const listed =
      own != null && !tmdb.some((image) => image.path === own)
        ? [{ path: own, width: null, height: null, language: null }, ...tmdb]
        : tmdb
    return [
      ...(local == null
        ? []
        : [
            {
              source: IMAGE_SOURCES.local,
              ref: local,
              width: null,
              height: null,
              language: null,
              current: isBeside(current),
            },
          ]),
      ...listed.map((image) => ({
        source: IMAGE_SOURCES.tmdb,
        ref: image.path,
        width: image.width,
        height: image.height,
        language: image.language,
        current: !isBeside(current) && current?.ref === image.path,
      })),
    ]
  }
  return {
    poster: options(ITEM_IMAGE_KINDS.poster),
    backdrop: options(ITEM_IMAGE_KINDS.backdrop),
    logo: options(ITEM_IMAGE_KINDS.logo),
  }
}
