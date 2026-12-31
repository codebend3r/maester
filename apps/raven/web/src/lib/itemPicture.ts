import { type EpisodeSummary, ITEM_IMAGE_KINDS, type MediaItem } from '@raven/core'
import { api } from '@/lib/api'

/**
 * A picture's own address, null for none, and its `srcset`, null for one that comes at a single
 * width, as a video's frame grab does.
 */
export type ItemPicture = { url: string | null; srcSet: string | null }

type ItemPictureProps = Parameters<typeof api.itemImageSrcSet>[0]

// An item's poster, still or backdrop at every width it comes in.
export const itemPicture = (picture: ItemPictureProps): ItemPicture => ({
  url: api.itemImageUrl(picture),
  srcSet: api.itemImageSrcSet(picture),
})

type PictureOrFrameProps = {
  picture: ItemPicture | undefined
  media: MediaItem | null | undefined
}

// `picture`, or the frame grab of `media` where the item has none.
export const pictureOrFrame = ({ picture, media }: PictureOrFrameProps): ItemPicture => {
  if (picture?.url != null) return picture
  return { url: media ? api.thumbnailUrl(media) : null, srcSet: null }
}

// An episode's still, or a frame grab of its file where it has none.
export const episodeStill = (episode: EpisodeSummary): ItemPicture =>
  pictureOrFrame({
    picture: itemPicture({
      id: episode.id,
      kind: ITEM_IMAGE_KINDS.still,
      version: episode.stillVersion,
    }),
    media: episode.primary,
  })
