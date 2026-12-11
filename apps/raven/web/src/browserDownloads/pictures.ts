import {
  artworkOfMedia,
  DOWNLOAD_ARTWORK_KINDS,
  ITEM_IMAGE_KINDS,
  type ItemImageKind,
} from '@raven/core'
import type { DiskPath, DownloadDisk } from '@/browserDownloads/disk'
import {
  type BrowserEntry,
  pictureExtensionOf,
  pictureFolderOf,
  type SavedPicture,
  thumbnailFolderOf,
} from '@/browserDownloads/entries'
import type { DownloadServer } from '@/browserDownloads/server'
import type { DownloadStore } from '@/browserDownloads/store'

// Where object URLs come from and go, so a test counts them.
export type ObjectUrls = { create: (blob: Blob) => string; revoke: (url: string) => void }

type DownloadPicturesDeps = {
  disk: DownloadDisk
  server: DownloadServer
  urls: ObjectUrls
  newId: () => string
  store: DownloadStore
}

export type DownloadPictures = {
  // The object URL of a saved picture; null until it is read from disk.
  urlOf: (pictureId: string) => string | null
  /**
   * A title's poster and title art, saved once for every download that wears them, or a video's
   * frame thumbnail when it has no poster. One that fails leaves the entry incomplete, so the
   * next fill asks again; it never fails the download.
   */
  save: (downloadId: string) => Promise<void>
  // Reads the pictures the account's downloads show into object URLs, once each; says whether any was asked for.
  load: () => Promise<boolean>
  /**
   * Asks again for the pictures a download could not get when it ran, first giving a video kept
   * with no picture its frame thumbnail; says whether any was lacking.
   */
  fill: () => Promise<boolean>
  // Lets go of the object URLs no download of the account shows any more.
  drop: () => void
  // Removes a title's pictures from disk once the last download that wore them is gone.
  removeOf: (entry: BrowserEntry) => Promise<void>
}

type SaveOneProps = {
  entry: BrowserEntry
  itemId: number
  kind: ItemImageKind
  version: string | null
}

type PictureOutcome = { saved: SavedPicture | null; isDone: boolean }

type ThumbnailArtwork = Extract<
  BrowserEntry['artwork'],
  { kind: typeof DOWNLOAD_ARTWORK_KINDS.thumbnail }
>

// The artwork an entry wears when it is a frame thumbnail; null for any other.
const thumbnailArtworkOf = ({ artwork }: BrowserEntry): ThumbnailArtwork | null =>
  artwork.kind === DOWNLOAD_ARTWORK_KINDS.thumbnail ? artwork : null

// The folder an entry's pictures are kept in: its thumbnail's, else its title's; null for none.
const pictureFolderOfEntry = (entry: BrowserEntry): DiskPath | null => {
  const { accountId, mediaId, titleItemId } = entry
  if (thumbnailArtworkOf(entry) !== null) return thumbnailFolderOf({ accountId, mediaId })
  return titleItemId === null ? null : pictureFolderOf({ accountId, itemId: titleItemId })
}

/**
 * Whether an entry could wear a frame thumbnail it was not given, kept before thumbnails were: a
 * video that shows no picture, with no title or a title with no poster.
 */
const mayGainThumbnail = ({ artwork }: BrowserEntry): boolean =>
  artwork.kind === DOWNLOAD_ARTWORK_KINDS.none

/**
 * The pictures the browser's downloads keep: on disk under their title's folder, and in memory
 * as the object URLs the page shows them by.
 */
export const createDownloadPictures = ({
  disk,
  server,
  urls,
  newId,
  store,
}: DownloadPicturesDeps): DownloadPictures => {
  const shown = new Map<string, string>()
  const turns: { last: Promise<void> } = { last: Promise.resolve() }
  // The files asked this visit whether they have a frame thumbnail, so each is asked once.
  const thumbnailsAsked = new Set<string>()

  const saveOne = async ({
    entry,
    itemId,
    kind,
    version,
  }: SaveOneProps): Promise<PictureOutcome> => {
    if (version === null) return { saved: null, isDone: true }
    const blob = await server.picture({ itemId, kind, version })
    const extension = blob === null ? null : pictureExtensionOf(blob.type)
    if (blob === null || extension === null) return { saved: null, isDone: false }
    const id = newId()
    const name = `${id}.${extension}`
    await disk.write({
      path: [...pictureFolderOf({ accountId: entry.accountId, itemId }), name],
      data: blob,
    })
    shown.set(id, urls.create(blob))
    return { saved: { id, name }, isDone: true }
  }

  type SaveThumbnailProps = { entry: BrowserEntry; artwork: ThumbnailArtwork }

  const saveThumbnail = async ({ entry, artwork }: SaveThumbnailProps): Promise<void> => {
    const { accountId, downloadId, mediaId } = entry
    const blob = await server.thumbnail({ mediaId, version: artwork.version })
    const extension = blob === null ? null : pictureExtensionOf(blob.type)
    if (blob === null || extension === null) return
    const id = newId()
    const name = `${id}.${extension}`
    await disk.write({ path: [...thumbnailFolderOf({ accountId, mediaId }), name], data: blob })
    shown.set(id, urls.create(blob))
    store.patch({
      downloadId,
      patch: { pictures: { art: { id, name }, logo: null, isComplete: true } },
    })
  }

  const saveNow = async (downloadId: string): Promise<void> => {
    const entry = store.entryOf(downloadId)
    if (entry === null || entry.pictures.isComplete) return
    const thumbnail = thumbnailArtworkOf(entry)
    if (thumbnail !== null) return saveThumbnail({ entry, artwork: thumbnail })
    const itemId = entry.titleItemId
    if (itemId === null) {
      return store.patch({
        downloadId,
        patch: { pictures: { ...entry.pictures, isComplete: true } },
      })
    }
    const shared = store
      .own()
      .find((other) => other.titleItemId === itemId && other.pictures.isComplete)
    if (shared !== undefined)
      return store.patch({ downloadId, patch: { pictures: shared.pictures } })
    const details = await server.api.getItem(itemId)
    const art =
      entry.pictures.art === null
        ? await saveOne({
            entry,
            itemId,
            kind: ITEM_IMAGE_KINDS.poster,
            version: details.posterVersion,
          })
        : { saved: entry.pictures.art, isDone: true }
    const logo =
      entry.pictures.logo === null
        ? await saveOne({
            entry,
            itemId,
            kind: ITEM_IMAGE_KINDS.logo,
            version: details.logoVersion,
          })
        : { saved: entry.pictures.logo, isDone: true }
    store.patch({
      downloadId,
      patch: {
        pictures: { art: art.saved, logo: logo.saved, isComplete: art.isDone && logo.isDone },
      },
    })
  }

  // One title at a time, so a fill and a run that want the same title's pictures save them once.
  const save: DownloadPictures['save'] = (downloadId) => {
    const saved = turns.last.then(() => saveNow(downloadId))
    turns.last = saved.catch(() => undefined)
    return saved
  }

  const load: DownloadPictures['load'] = async () => {
    const wanted = store.own().flatMap((entry) => {
      const folder = pictureFolderOfEntry(entry)
      if (folder === null) return []
      return [entry.pictures.art, entry.pictures.logo].flatMap((saved) =>
        saved === null || shown.has(saved.id) ? [] : [{ saved, path: [...folder, saved.name] }],
      )
    })
    const read = await Promise.all(
      wanted.map(async ({ saved, path }) => ({
        saved,
        blob: await disk.read(path).catch(() => null),
      })),
    )
    read.forEach(({ saved, blob }) => {
      if (blob !== null && !shown.has(saved.id)) shown.set(saved.id, urls.create(blob))
    })
    return read.length > 0
  }

  // Gives a video kept with no picture its file's frame thumbnail, when the server has one ready.
  const gainThumbnail = async ({ downloadId, mediaId }: BrowserEntry): Promise<void> => {
    const media = await server.api.getMedia(mediaId)
    thumbnailsAsked.add(downloadId)
    const artwork = artworkOfMedia(media)
    if (artwork.kind !== DOWNLOAD_ARTWORK_KINDS.thumbnail) return
    store.patch({
      downloadId,
      patch: { artwork, pictures: { art: null, logo: null, isComplete: false } },
    })
  }

  const fill: DownloadPictures['fill'] = async () => {
    const bare = store
      .own()
      .filter((entry) => mayGainThumbnail(entry) && !thumbnailsAsked.has(entry.downloadId))
    await bare.reduce<Promise<void>>(async (previous, entry) => {
      await previous
      await gainThumbnail(entry).catch(() => undefined)
    }, Promise.resolve())
    const lacking = store.own().filter(({ pictures }) => !pictures.isComplete)
    await lacking.reduce<Promise<void>>(async (previous, { downloadId }) => {
      await previous
      await save(downloadId).catch(() => undefined)
    }, Promise.resolve())
    return lacking.length > 0
  }

  const drop: DownloadPictures['drop'] = () => {
    const held = new Set(
      store.own().flatMap(({ pictures }) => [pictures.art?.id ?? null, pictures.logo?.id ?? null]),
    )
    shown.forEach((url, id) => {
      if (held.has(id)) return
      urls.revoke(url)
      shown.delete(id)
    })
  }

  // A folder goes with the last of the account's downloads that keeps its pictures there.
  const removeOf: DownloadPictures['removeOf'] = async (entry) => {
    const folder = pictureFolderOfEntry(entry)
    if (folder === null) return
    const name = folder.join('/')
    const isShared = store
      .all()
      .some((other) => (pictureFolderOfEntry(other)?.join('/') ?? null) === name)
    if (isShared) return
    await disk.remove(folder).catch(() => undefined)
  }

  return { urlOf: (pictureId) => shown.get(pictureId) ?? null, save, load, fill, drop, removeOf }
}
