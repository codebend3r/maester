import { plural } from '@raven/core'
import { PIN_PAD_SHARED_COPY } from '@raven/ui/headless'

const CLOCK = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' })

type PausedForProps = { hours: number; until: number }

type TriesUsedProps = { used: number; allowed: number }

export const PIN_PAD_COPY = {
  ...PIN_PAD_SHARED_COPY,
  title: 'Unlock library',
  hint: 'Enter your PIN to open locked libraries in this browser.',
  wrong: (left: number) => `Wrong PIN. ${plural({ n: left, one: 'try', many: 'tries' })} left.`,
  triesUsed: ({ used, allowed }: TriesUsedProps) => `${used} of ${allowed} tries used`,
  pausedTitle: 'Too many wrong PINs',
  pausedFor: ({ hours, until }: PausedForProps) =>
    `Unlocking is paused for ${plural({ n: hours, one: 'hour', many: 'hours' })}. Try again after ${CLOCK.format(until)}.`,
  pausedEverywhere: 'The pause holds in every browser and app signed in to this account.',
} as const
