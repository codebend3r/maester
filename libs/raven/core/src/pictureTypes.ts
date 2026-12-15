import { CONTENT_TYPES, mimeEssence } from '@shared/http'
import { type Infer, oneOf } from '@/schema'

// The kinds of picture file a download keeps, by the extension each is saved under.
export const PICTURE_EXTENSIONS = { jpg: 'jpg', png: 'png', webp: 'webp', avif: 'avif' } as const

export const isPictureExtension = oneOf(Object.values(PICTURE_EXTENSIONS))

export type PictureExtension = Infer<typeof isPictureExtension>

// The content type each kind of picture file is served as.
export const PICTURE_CONTENT_TYPES = {
  [PICTURE_EXTENSIONS.jpg]: CONTENT_TYPES.jpeg,
  [PICTURE_EXTENSIONS.png]: CONTENT_TYPES.png,
  [PICTURE_EXTENSIONS.webp]: CONTENT_TYPES.webp,
  [PICTURE_EXTENSIONS.avif]: CONTENT_TYPES.avif,
} as const satisfies Record<PictureExtension, string>

// The extension a picture of a response's content type is saved under; null for any other type.
export const pictureExtensionOf = (contentType: string | null): PictureExtension | null => {
  const type = mimeEssence(contentType ?? '')
  return (
    isPictureExtension.values.find((extension) => PICTURE_CONTENT_TYPES[extension] === type) ?? null
  )
}
