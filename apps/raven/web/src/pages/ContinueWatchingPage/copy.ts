import { CONTINUE_WATCHING_SHARED_COPY } from '@raven/ui/headless'

export const CONTINUE_WATCHING_COPY = {
  ...CONTINUE_WATCHING_SHARED_COPY,
  intro: 'Every video you have started and not finished, the most recently watched first.',
} as const
