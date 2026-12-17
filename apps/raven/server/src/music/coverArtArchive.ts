import { isMbid, isNumber, isString } from '@raven/core'
import { CONTENT_TYPES, HEADERS, HTTP_STATUSES } from '@shared/server'
import { arrayOf, recordOf, recordsOf, stringOf } from '@/externalJson'
import { RAVEN_CONTENT_TYPES } from '@/http'
import type { OutboundFetch } from '@/outboundFetch'
import { RAVEN_USER_AGENT } from '@/music/userAgent'
import { type RateLimit, createRateLimit } from '@/work/concurrency'

const ARCHIVE = 'https://coverartarchive.org'

// One call may take this long before the archive counts as away.
const TIMEOUT_MS = 10_000

/**
 * The Cover Art Archive names no limit of its own, and its pictures come
 * from the Internet Archive, which is slow and shared. One limit for the
 * whole server, whoever asks: the cover a page shows, an owner's options
 * and a rematch of every album's cover.
 */
const ARCHIVE_LIMIT: RateLimit = createRateLimit({ perSecond: 4, inFlight: 2 })

// The picture formats the archive holds that a cover is made from.
export const ARCHIVE_EXTENSIONS = { jpg: 'jpg', png: 'png' } as const

type ArchiveExtension = (typeof ARCHIVE_EXTENSIONS)[keyof typeof ARCHIVE_EXTENSIONS]

// One picture the archive holds of a release: the release's id, the archive's id of the file and its format.
export type ArchiveImageRef = { release: string; id: string; extension: ArchiveExtension }

// A front picture as the archive lists it, with what MusicBrainz's editors filed it under and said of it.
export type ArchiveImage = ArchiveImageRef & {
  types: string[]
  comment: string
  // Whether it is the one front the archive serves as the release's cover.
  isMainFront: boolean
}

// The types MusicBrainz files a picture under, of which a cover is the front alone.
export const ARCHIVE_TYPES = { front: 'Front' } as const

const ARCHIVE_FIELDS = {
  images: 'images',
  types: 'types',
  front: 'front',
  comment: 'comment',
  image: 'image',
  id: 'id',
} as const

/**
 * What a comment says is laid over or around the artwork: a sticker or a
 * hype sticker, an obi, a slipcase, slipcover or O-card, shrink wrap or
 * cellophane, a sealed copy, a promo stamp, a cut-out or a punched hole, a
 * price tag and a watermark.
 */
const OVERLAY = String.raw`(?:sticker|hype|obi|slip[ -]?(?:case|cover|sleeve)|o-?card|shrink|cellophane|sealed|stamp|cut-?out|hole[ -]?punch|punch[ -]?hole|price[ -]?tag|watermark)`

// A mention that says the thing is not there: "no sticker", "without the obi", "sticker removed", "stickerless".
const DENIED = new RegExp(
  String.raw`\b(?:no|not|without|w/o|sans|minus)\s+(?:[\w-]+\s+){0,2}?${OVERLAY}\w*(?:\s+${OVERLAY}\w*)*|\b${OVERLAY}\w*\s+(?:removed|free)\b|\b${OVERLAY}-?(?:less|free)\b`,
  'gi',
)

const MENTIONED = new RegExp(String.raw`\b${OVERLAY}`, 'i')

type IsCleanProps = Pick<ArchiveImage, 'types' | 'comment'>

/**
 * Whether an archive picture is the artwork alone. It is passed over when
 * either holds:
 *
 * - MusicBrainz files it under any type beside Front. Sticker, Obi and
 *   Watermark say something is laid over the art, Raw/Unedited that the scan
 *   is uncropped, and every other type (Back, Spine, Booklet, Tray, Panel,
 *   Medium and the rest) that the picture shows more than the front.
 * - Its comment mentions something laid over the art (`OVERLAY`), unless
 *   the mention says it is not there (`DENIED`).
 *
 * A picture among an album's own files carries no such notes, so it always
 * counts as clean.
 */
export const isCleanCover = ({ types, comment }: IsCleanProps): boolean =>
  types.every((type) => type === ARCHIVE_TYPES.front) &&
  !MENTIONED.test(comment.replace(DENIED, ' '))

// The archive's id of a file, which its JSON gives as text for some pictures and a number for others.
const imageIdOf = (value: unknown): string | null => {
  const id = isNumber(value) ? String(value) : stringOf(value)
  return id !== null && /^\d+$/.test(id) ? id : null
}

// The archive's format for a file's own: a PNG is kept as one, a JPEG under either spelling as `jpg`.
const formatOf = (format: string): ArchiveExtension =>
  format.toLowerCase() === ARCHIVE_EXTENSIONS.png ? ARCHIVE_EXTENSIONS.png : ARCHIVE_EXTENSIONS.jpg

const extensionOf = (address: string | null): ArchiveExtension | null => {
  const format = /\.(jpe?g|png)$/i.exec(address ?? '')?.[1]
  return format === undefined ? null : formatOf(format)
}

type ArchiveImagesOfProps = { release: string; body: unknown }

// The front pictures in the archive's listing of a release, the main front first; one in another format (a PDF, a GIF) is left out.
export const archiveImagesOf = ({ release, body }: ArchiveImagesOfProps): ArchiveImage[] =>
  recordsOf(recordOf(body)[ARCHIVE_FIELDS.images])
    .flatMap((image) => {
      const types = arrayOf(image[ARCHIVE_FIELDS.types]).filter(isString)
      const id = imageIdOf(image[ARCHIVE_FIELDS.id])
      const extension = extensionOf(stringOf(image[ARCHIVE_FIELDS.image]))
      if (!types.includes(ARCHIVE_TYPES.front) || id === null || extension === null) return []
      return [
        {
          release,
          id,
          extension,
          types,
          comment: stringOf(image[ARCHIVE_FIELDS.comment]) ?? '',
          isMainFront: !!image[ARCHIVE_FIELDS.front],
        },
      ]
    })
    .toSorted((a, b) => Number(b.isMainFront) - Number(a.isMainFront))

// The archive's address of a release's listing, and of one of its pictures as uploaded or at 500 pixels.
const releaseAddress = (release: string): string =>
  `${ARCHIVE}/release/${encodeURIComponent(release)}`

export const ARCHIVE_ADDRESSES = {
  listing: releaseAddress,
  original: ({ release, id, extension }: ArchiveImageRef) =>
    `${releaseAddress(release)}/${id}.${extension}`,
  preview: ({ release, id }: ArchiveImageRef) => `${releaseAddress(release)}/${id}-500.jpg`,
  front: (release: string) => `${releaseAddress(release)}/front-500`,
  groupFront: (group: string) => `${ARCHIVE}/release-group/${encodeURIComponent(group)}/front-500`,
} as const

// What an archive cover's stored reference looks like: `<release id>/<file id>.<format>`.
const STORED_REF = /^([0-9a-f-]{36})\/(\d+)\.(jpg|png)$/

// How an album's row names an archive picture it wears.
export const archiveRefOf = ({ release, id, extension }: ArchiveImageRef): string =>
  `${release}/${id}.${extension}`

// The name the image cache keeps an archive picture's file under, without its format: `<release id>-<file id>`.
export const archiveFileStem = ({ release, id }: ArchiveImageRef): string => `${release}-${id}`

/**
 * The archive picture a stored reference names; null for a bare release
 * id, which names the release's main front at 500 pixels, as an album
 * matched before covers were picked still does.
 */
export const archiveImageOf = (ref: string): ArchiveImageRef | null => {
  const [, release, id, format] = STORED_REF.exec(ref) ?? []
  if (release === undefined || id === undefined || format === undefined || !isMbid(release)) {
    return null
  }
  return { release, id, extension: formatOf(format) }
}

type CoverArtRequestProps = {
  fetch: OutboundFetch
  url: string
  // The `Accept` the call sends: JSON for a listing, an image for a picture.
  accept: string
  // The bytes to ask for, as a `Range` header's value, for a picture measured by its header.
  range?: string
  timeoutMs?: number
}

/**
 * One call to the Cover Art Archive, in its turn under the server's one
 * limit and naming Raven in its `User-Agent`. The rate is halved when the
 * archive says it is asked too much.
 */
export const coverArtRequest = async ({
  fetch,
  url,
  accept,
  range,
  timeoutMs = TIMEOUT_MS,
}: CoverArtRequestProps): Promise<Response> => {
  const response = await ARCHIVE_LIMIT.run(() =>
    fetch({
      url,
      init: {
        headers: {
          [HEADERS.accept]: accept,
          [HEADERS.userAgent]: RAVEN_USER_AGENT,
          ...(range === undefined ? {} : { [HEADERS.range]: range }),
        },
        signal: AbortSignal.timeout(timeoutMs),
      },
    }),
  )
  if (
    response.status === HTTP_STATUSES.tooManyRequests ||
    response.status === HTTP_STATUSES.unavailable
  ) {
    ARCHIVE_LIMIT.slowDown()
  }
  return response
}

/**
 * The bytes of an archive picture read to learn its size: a JPEG's or a
 * PNG's header sits well inside them, so a scan of many megabytes is
 * measured for a quarter of one.
 */
export const ARCHIVE_HEADER_BYTES = 262_144

type ReadProps = {
  reader: ReadableStreamDefaultReader<Uint8Array>
  chunks: readonly Uint8Array[]
  // How many bytes are still wanted.
  left: number
}

// The chunks of a body up to the bytes wanted, the rest left unread.
const read = async ({ reader, chunks, left }: ReadProps): Promise<readonly Uint8Array[]> => {
  if (left <= 0) return chunks
  const { done, value } = await reader.read()
  if (done) return chunks
  return read({ reader, chunks: [...chunks, value], left: left - value.byteLength })
}

type ArchiveHeaderProps = { fetch: OutboundFetch; image: ArchiveImageRef }

/**
 * The bytes an archive picture as uploaded opens with, or null when it
 * cannot be had. They are asked for as a range, and no more of the answer
 * is read than that: a host that ignores the range sends the whole scan.
 */
export const archiveHeader = async ({
  fetch,
  image,
}: ArchiveHeaderProps): Promise<Buffer | null> => {
  try {
    const response = await coverArtRequest({
      fetch,
      url: ARCHIVE_ADDRESSES.original(image),
      accept: RAVEN_CONTENT_TYPES.anyImage,
      range: `bytes=0-${ARCHIVE_HEADER_BYTES - 1}`,
    })
    const reader = response.ok ? response.body?.getReader() : undefined
    if (reader === undefined) return null
    const chunks = await read({ reader, chunks: [], left: ARCHIVE_HEADER_BYTES })
    await reader.cancel()
    return Buffer.concat(chunks).subarray(0, ARCHIVE_HEADER_BYTES)
  } catch {
    return null
  }
}

// Whether the archive answered that it holds nothing for a release.
export const isArchiveMissing = (response: Response): boolean =>
  response.status === HTTP_STATUSES.notFound

type ArchiveFrontsProps = { fetch: OutboundFetch; release: string }

// The front pictures the archive lists for a release, the main front first; none when it holds nothing for it.
export const archiveFronts = async ({
  fetch,
  release,
}: ArchiveFrontsProps): Promise<ArchiveImage[]> => {
  const response = await coverArtRequest({
    fetch,
    url: ARCHIVE_ADDRESSES.listing(release),
    accept: CONTENT_TYPES.json,
  })
  if (isArchiveMissing(response)) return []
  if (!response.ok) throw new Error(`The Cover Art Archive answered ${response.status}`)
  const body: unknown = await response.json()
  return archiveImagesOf({ release, body })
}
