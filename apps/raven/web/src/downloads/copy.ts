import { formatBytes } from '@raven/core'
import { APP_HOSTS, type AppHostKind } from '@/stores/appHost'

type SpaceProps = { used: number; free: number; computer: string }
type HelpLine = (computer: string) => string
type SpaceLine = (props: SpaceProps) => string

export const DOWNLOADS_SECTION_COPY = {
  help: {
    [APP_HOSTS.desktop]: (computer: string) => `What Raven keeps on this ${computer}.`,
    [APP_HOSTS.browser]: () => 'What raven keeps in this browser, to play with no connection.',
  } as const satisfies Record<AppHostKind, HelpLine>,
  deleteOnceWatchedHint:
    'What a new download starts with. A download set so goes a while after its last minutes play.',
  space: {
    [APP_HOSTS.desktop]: ({ used, free, computer }: SpaceProps) =>
      `${formatBytes(used)} of downloads, ${formatBytes(free)} free on this ${computer}.`,
    [APP_HOSTS.browser]: ({ used, free }: SpaceProps) =>
      `${formatBytes(used)} of downloads, ${formatBytes(free)} free in this browser.`,
  } as const satisfies Record<AppHostKind, SpaceLine>,
  deleteAllQuestion: 'Delete all downloads?',
  deleteAllFreeing: (used: number) => `Delete all downloads? ${formatBytes(used)} will be freed.`,
  deleteAll: 'Delete all',
  showInFinder: 'Show in Finder',
  deleteAllDownloads: 'Delete all downloads',
} as const
