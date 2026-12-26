import type { ShownPictures } from '@/layouts/downloadsKit'
import type { Picture } from '@/queries/cards'
import { useDownloadQueue } from '@/stores/downloads'

// What a group or a row keeps of its pictures: their paths under the documents.
type SavedPictures = { artPath: string | null; logoPath: string | null }

// Gives a group or a row its pictures' addresses on this device now, since the documents folder moves on an update.
type WithPictures = <T extends SavedPictures>(saved: T) => T & ShownPictures

export const useSavedPictures = (): WithPictures => {
  const disk = useDownloadQueue((state) => state.device.disk)
  const pictureAt = (path: string | null): Picture | null =>
    path === null ? null : { uri: disk.uriOf(path), headers: {} }
  return (saved) => ({
    ...saved,
    art: pictureAt(saved.artPath),
    logo: pictureAt(saved.logoPath),
  })
}
