import { SERVER_SWITCHER_SHARED_COPY } from '@raven/ui/headless'

export const SERVER_SWITCHER_COPY = {
  ...SERVER_SWITCHER_SHARED_COPY,
  using: (name: string) => `Server: ${name}`,
  needsHttps: 'Needs an https address',
} as const
