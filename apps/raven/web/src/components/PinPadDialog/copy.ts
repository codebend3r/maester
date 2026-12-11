import { plural } from '@raven/core'

const CLOCK = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' })

type PausedForProps = { hours: number; until: number }

type TriesUsedProps = { used: number; allowed: number }

export const PIN_PAD_COPY = {
  title: 'Unlock library',
  hint: 'Enter your PIN to open locked libraries in this browser.',
  pad: 'PIN pad',
  empty: 'Enter the PIN',
  dot: '●',
  entered: (count: number) => (count === 1 ? '1 digit entered' : `${count} digits entered`),
  backspace: 'Delete the last digit',
  unlock: 'Unlock',
  wrong: (left: number) => `Wrong PIN. ${plural({ n: left, one: 'try', many: 'tries' })} left.`,
  triesUsed: ({ used, allowed }: TriesUsedProps) => `${used} of ${allowed} tries used`,
  pausedTitle: 'Too many wrong PINs',
  pausedFor: ({ hours, until }: PausedForProps) =>
    `Unlocking is paused for ${plural({ n: hours, one: 'hour', many: 'hours' })}. Try again after ${CLOCK.format(until)}.`,
  pausedEverywhere: 'The pause holds in every browser and app signed in to this account.',
  close: 'Close',
} as const
