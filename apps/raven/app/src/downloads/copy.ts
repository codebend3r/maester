import { formatBytes, plural, seasonLabel } from '@raven/core'

type CountProps = { done: number; total: number }

type OnDeviceProps = {
  count: number
  bytes: number
  // The device's own name: "iPhone".
  device: string
}

type SeasonProps = { title: string; season: number }

// What the downloads say, on the Download buttons and in Downloads.
export const DOWNLOAD_COPY = {
  title: 'Downloads',
  // Between the facts of one line: "3 episodes · 4.2 GB".
  separator: ' · ',
  download: 'Download',
  downloadAll: (what: string) => `Download ${what}`,
  queued: 'Queued',
  // The first in the queue, before it can start and once nothing but its turn is left.
  next: 'Next',
  readyNext: 'Ready next',
  // Where the server stands with a download: the file goes as it is, or its MP4 copy is made first.
  noConversion: 'No conversion needed',
  needsConversion: 'Needs conversion',
  converting: (percent: number) => `Converting on server ${percent}%`,
  converted: 'Converted',
  downloading: (percent: number) => `${percent}%`,
  downloadingSome: ({ done, total }: CountProps) => `Downloading ${done} of ${total}`,
  downloaded: 'Downloaded',
  deleteDownload: 'Delete download',
  retry: 'Retry',
  retryDownload: 'Retry download',
  cancelDownload: (title: string) => `Cancel downloading ${title}`,
  playTitle: (title: string) => `Play ${title}`,
  deleteTitle: (title: string) => `Delete ${title}`,
  deleteAll: 'Delete all',
  deleteAllAsk: 'Delete every download shown here?',
  keep: 'Keep',
  available: (bytes: number) => `${formatBytes(bytes)} available`,
  used: (bytes: number) => `Downloads use ${formatBytes(bytes)}`,
  // How long a download will take at its current speed: "36m left".
  timeLeft: (duration: string) => `${duration} left`,
  progress: ({ done, total }: CountProps) =>
    total > 0 ? `${formatBytes(done)} of ${formatBytes(total)}` : formatBytes(done),
  underway: 'Downloading',
  // All that is said of what comes in from a locked library: never its name, its picture or a count.
  inProgress: 'Downloads in progress',
  finished: 'On this device',
  // The picker over the finished downloads: everything, or by library.
  show: 'Show',
  showAll: 'All',
  showByLibrary: 'By library',
  // The library section for downloads whose library is unknown.
  otherLibrary: 'Other',
  // Under a library's name on its Downloads page: "11 downloads · 107.7 GB on this iPhone".
  onDevice: ({ count, bytes, device }: OnDeviceProps) =>
    `${plural({ n: count, one: 'download', many: 'downloads' })} · ${formatBytes(bytes)} on this ${device}`,
  // The order a library's Downloads page lists its titles in.
  sort: 'Sort',
  // The button on a phone's row that opens Play and Delete.
  moreOf: (title: string) => `More for ${title}`,
  // The sheet a long press on a finished download opens.
  play: 'Play',
  playAll: 'Play all',
  none: 'Nothing downloaded yet. Download a movie, a show or an album from its page.',
  notHere: 'Downloads are on iPhone and iPad.',
  cantDownload: "This video can't be downloaded to this device.",
  unreachable: "The server this download is on can't be reached.",
  failed: "The download didn't finish.",
  season: ({ title, season }: SeasonProps) => `${title} · ${seasonLabel(season)}`,
  episodes: (count: number) => (count === 1 ? '1 episode' : `${count} episodes`),
  tracks: (count: number) => (count === 1 ? '1 track' : `${count} tracks`),
} as const
