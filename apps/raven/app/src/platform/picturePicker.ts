import { AVATAR_RULES, isAvatarDataUrl } from '@raven/core'
import { ImageManipulator, type ImageRef, SaveFormat } from 'expo-image-manipulator'
import { type ImagePickerAsset, launchImageLibraryAsync } from 'expo-image-picker'

import { PICTURE_OUTCOMES, type PictureChoice } from '@/platform/profilePicture'
import { squareCropOf } from '@/platform/squareCrop'

// The kinds a picture is kept as, the smaller first, for a device that cannot write it.
const KINDS = [
  { format: SaveFormat.WEBP, type: AVATAR_RULES.preferred },
  { format: SaveFormat.JPEG, type: AVATAR_RULES.fallback },
] as const

type EncodedProps = { picture: ImageRef; kind: (typeof KINDS)[number] }

// The drawn picture as a data URL of one kind, or null where the device cannot write it or it is too large.
const encodedOf = async ({ picture, kind }: EncodedProps): Promise<string | null> => {
  try {
    const { base64 } = await picture.saveAsync({
      format: kind.format,
      compress: AVATAR_RULES.quality,
      base64: true,
    })
    const url = `data:${kind.type};base64,${base64 ?? ''}`
    return isAvatarDataUrl(url) ? url : null
  } catch {
    return null
  }
}

// The middle square of a photo, drawn small and encoded; null when no kind of it can be kept.
const avatarOf = async ({ uri, width, height }: ImagePickerAsset): Promise<string | null> => {
  const { size } = AVATAR_RULES
  const picture = await ImageManipulator.manipulate(uri)
    .crop(squareCropOf({ width, height }))
    .resize({ width: size, height: size })
    .renderAsync()
  const [preferred, fallback] = KINDS
  return (await encodedOf({ picture, kind: preferred })) ?? encodedOf({ picture, kind: fallback })
}

/**
 * The device's own photo picker, which shows the app only the photo chosen and so asks for no
 * permission, and the photo as the small square the account keeps.
 */
export const pickProfilePicture = async (): Promise<PictureChoice> => {
  const picked = await launchImageLibraryAsync({ mediaTypes: ['images'] })
  const [photo] = picked.assets ?? []
  if (photo === undefined) return { outcome: PICTURE_OUTCOMES.cancelled }
  const avatar = await avatarOf(photo).catch(() => null)
  return avatar === null
    ? { outcome: PICTURE_OUTCOMES.unreadable }
    : { outcome: PICTURE_OUTCOMES.chosen, avatar }
}
