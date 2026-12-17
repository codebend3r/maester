import { plural } from '@raven/core'

// How a rematch of a library's covers went: the albums looked at, and what came of each.
export type CoverRematchTally = {
  total: number
  looked: number
  changed: number
  kept: number
  noneClean: number
  // Albums whose cover an owner chose, which are never looked at.
  chosen: number
}

type ProgressProps = Pick<CoverRematchTally, 'looked' | 'total' | 'changed'>

const albums = (n: number): string => plural({ n, one: 'album', many: 'albums' })

// The albums a pass did not reach, when it stopped before the last.
const leftOf = ({ looked, total }: CoverRematchTally): string =>
  looked === total ? '' : ` Not reached, and left as they are: ${albums(total - looked)}.`

// The albums whose cover an owner chose, when there are any.
const chosenOf = (chosen: number): string =>
  chosen === 0 ? '' : ` Left with a cover chosen by hand: ${albums(chosen)}.`

// What a rematch of covers tells the account that started it; each is a notification.
export const COVER_REMATCH_COPY = {
  progress: ({ looked, total, changed }: ProgressProps) =>
    `Rematching covers: ${looked} of ${albums(total)} looked at, ${changed} changed so far.`,
  finished: (tally: CoverRematchTally) =>
    `Covers are rematched: ${tally.changed} changed, ${tally.kept} kept, ${tally.noneClean} with no clean cover found.${chosenOf(tally.chosen)}${leftOf(tally)}`,
  failed: (reason: string) => `Rematching covers stopped: ${reason}`,
} as const
