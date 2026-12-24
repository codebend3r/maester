import {
  type Guard,
  type Infer,
  isBoolean,
  isNumber,
  isString,
  listOf,
  literal,
  object,
  oneOf,
  union,
} from '@/schema'

/**
 * The routes a device downloads a video through when its player cannot open the original
 * file (an MKV on an iPad): `prepare` asks the server to remux the video into an MP4 the
 * device plays, and says how far along that copy is; `file` serves the finished copy with
 * byte ranges, opened by a media ticket as `file` serves the original.
 */
export const DEVICE_DOWNLOAD_PATHS = {
  prepare: '/api/media/:id/device-download',
  file: '/api/media/:id/device-download/file',
} as const

// The placeholders `DEVICE_DOWNLOAD_PATHS` name.
export const DEVICE_DOWNLOAD_PARAMS = { id: 'id' } as const

/**
 * The copies the server makes of a video. `copy` keeps the picture as it is, for a player
 * that decodes it but cannot open the container (an MKV on an iPad). `sdr` encodes it again
 * as 8-bit H.264 in BT.709 with AAC stereo sound, which every browser plays offline: HDR is
 * tone mapped. Dolby Vision profile 5 has no `sdr` copy, and asking for one fails.
 */
export const DEVICE_DOWNLOAD_VARIANTS = { copy: 'copy', sdr: 'sdr' } as const

export const isDeviceDownloadVariant = oneOf(Object.values(DEVICE_DOWNLOAD_VARIANTS))

export type DeviceDownloadVariant = Infer<typeof isDeviceDownloadVariant>

// The query parameter both routes take to name the copy; without it the copy is `copy`.
export const DEVICE_DOWNLOAD_VARIANT_PARAM = 'variant'

// The copy a client that names none gets, as the apps shipped before `sdr` ask.
export const DEFAULT_DEVICE_DOWNLOAD_VARIANT = DEVICE_DOWNLOAD_VARIANTS.copy

/**
 * The query `DEVICE_DOWNLOAD_PATHS.file` takes to hold the request until a copy still being made
 * is whole, in place of its 409: what a device asks as it goes to sleep, so the system's own
 * background download waits for the copy while the app is suspended.
 */
export const DEVICE_DOWNLOAD_WAIT = { param: 'wait', value: '1' } as const

// Where the server's MP4 copy of a video stands.
export const DEVICE_DOWNLOAD_STATES = {
  preparing: 'preparing',
  ready: 'ready',
  failed: 'failed',
} as const

/**
 * `GET DEVICE_DOWNLOAD_PATHS.prepare`'s answer. Asking starts the copy when none is cached
 * or running. `progress` is from 0 to 1; `bytes` is the finished copy's size.
 */
export const isDeviceDownload = union(
  object({ state: literal(DEVICE_DOWNLOAD_STATES.preparing), progress: isNumber }),
  object({ state: literal(DEVICE_DOWNLOAD_STATES.ready), bytes: isNumber }),
  object({ state: literal(DEVICE_DOWNLOAD_STATES.failed), message: isString }),
)

export type DeviceDownload = Infer<typeof isDeviceDownload>

// Where a device asks for its downloads' permits.
export const DOWNLOAD_PERMITS_PATH = '/api/download-permits'

/**
 * The header a download's calls carry its permit in: its ticket, its copy's progress and its
 * tracks. A header and not a query, so no address or access log holds it.
 */
export const DOWNLOAD_PERMIT_HEADER = 'x-raven-download-permit'

// The most media one ask for permits names; a longer download is asked for in turns.
export const MOST_DOWNLOAD_PERMITS = 500

const isMediaIds = listOf(isNumber)

const isPermitIds: Guard<number[]> = (value): value is number[] =>
  isMediaIds(value) && value.length <= MOST_DOWNLOAD_PERMITS

// `POST DOWNLOAD_PERMITS_PATH`: the media a device is about to download.
export const isDownloadPermitsRequest = object({ mediaIds: isPermitIds })

export type DownloadPermitsRequest = Infer<typeof isDownloadPermitsRequest>

/**
 * Leave to finish one download, given while the account can see its media: with it the same
 * account goes on downloading that media, and nothing else, after its library locks again.
 * `token` is worth nothing without the account's own sign-in. `isLocked` says whether the
 * library is behind the PIN, so the device hides the download while it is.
 */
const isDownloadPermit = object({
  mediaId: isNumber,
  token: isString,
  // Milliseconds since the epoch.
  expiresAt: isNumber,
  isLocked: isBoolean,
})

export type DownloadPermit = Infer<typeof isDownloadPermit>

// The permits of the media the account may see now; any other asked for is left out.
export const isDownloadPermits = object({ permits: listOf(isDownloadPermit) })

export type DownloadPermits = Infer<typeof isDownloadPermits>
