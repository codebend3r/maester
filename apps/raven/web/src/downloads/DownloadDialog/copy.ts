import { formatBytes, plural } from '@raven/core'
import { APP_HOSTS, type AppHostKind } from '@/stores/appHost'

type QuestionProps = { title: string; files: string; bytes: number }
type RoomProps = { free: number; computer: string }
type RoomLine = (props: RoomProps) => string
type ShortProps = { bytes: number; free: number }

export const DOWNLOAD_DIALOG_COPY = {
  title: {
    [APP_HOSTS.desktop]: 'Download to Raven',
    [APP_HOSTS.browser]: 'Download to this browser',
  } as const satisfies Record<AppHostKind, string>,
  movies: (n: number) => plural({ n, one: 'movie', many: 'movies' }),
  question: ({ title, files, bytes }: QuestionProps) =>
    `Download ${title} (${files}, ${formatBytes(bytes)})?`,
  room: {
    [APP_HOSTS.desktop]: ({ free, computer }: RoomProps) =>
      `${formatBytes(free)} free on this ${computer}.`,
    [APP_HOSTS.browser]: ({ free }: RoomProps) =>
      `${formatBytes(free)} free in this browser. It downloads while raven is open, and carries on the next time it is.`,
  } as const satisfies Record<AppHostKind, RoomLine>,
  short: ({ bytes, free }: ShortProps) => `Needs ${formatBytes(bytes)}; ${formatBytes(free)} free.`,
  alreadyDownloaded: (title: string) => `${title} is already downloaded.`,
  locked: "This title is in a locked library, so it can't be downloaded.",
  signInFirst: 'Sign in to raven to download from it, then download again.',
} as const
