import { COMPUTER_NAMES, formatBytes, plural } from '@raven/core'
import { COMMON_COPY } from '@/lib/copy'
import { APP_HOSTS, type AppHostKind } from '@/stores/appHost'

type ComputerName = (typeof COMPUTER_NAMES)[keyof typeof COMPUTER_NAMES]

// Where the downloads are kept, as the line over them ends.
const KEPT_WHERE = {
  [APP_HOSTS.desktop]: (computer) => `on this ${computer}`,
  [APP_HOSTS.browser]: () => 'in this browser',
} as const satisfies Record<AppHostKind, (computer: ComputerName) => string>

type HeldProps = {
  count: number
  bytes: number
  library: string
  host: AppHostKind
  computer: ComputerName
}

type PlayTitleProps = { title: string; season: string | null }

type ProgressProps = { downloaded: string; speed: string; left: string | null }

export const LIBRARY_DOWNLOADS_COPY = {
  held: ({ count, bytes, library, host, computer }: HeldProps) =>
    `${plural({ n: count, one: 'download', many: 'downloads' })} from ${library}${COMMON_COPY.separator}${formatBytes(bytes)} ${KEPT_WHERE[host](computer)}`,
  empty: (library: string) =>
    `Nothing from ${library} is downloaded here. Choose Download on a title to keep it.`,
  underway: 'On their way',
  downloaded: 'Downloaded',
  progress: ({ downloaded, speed, left }: ProgressProps) =>
    [downloaded, speed, left === null ? null : `${left} left`]
      .filter((part) => part !== null)
      .join(COMMON_COPY.separator),
  playTitle: ({ title, season }: PlayTitleProps) =>
    ['Play', title, season].filter((part) => part !== null).join(' '),
} as const
