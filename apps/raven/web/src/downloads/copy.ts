import { formatBytes } from '@raven/core'
import { APP_HOSTS, type AppHostKind } from '@/stores/appHost'

type HostLine = (computer: string) => string

export const DOWNLOADS_SECTION_COPY = {
  scope: {
    [APP_HOSTS.desktop]: (computer: string) => `This ${computer}`,
    [APP_HOSTS.browser]: () => 'This browser',
  } as const satisfies Record<AppHostKind, HostLine>,
  // After how much room is free.
  where: {
    [APP_HOSTS.desktop]: (computer: string) => `on this ${computer}`,
    [APP_HOSTS.browser]: () => 'in this browser',
  } as const satisfies Record<AppHostKind, HostLine>,
  deleteOnceWatchedHint: 'The default for new downloads.',
  folder: 'Downloads folder',
  showInFinder: 'Show in Finder',
  deleteAllQuestion: 'Delete all downloads?',
  deleteAllFreeing: (used: number) => `Delete all downloads? ${formatBytes(used)} will be freed.`,
} as const
