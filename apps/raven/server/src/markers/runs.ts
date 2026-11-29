/** Where a run of ascending numbers starts and ends. */
export type Run = { from: number; to: number }

type RunsAcrossProps = { values: readonly number[]; gap: number }

/** Ascending values joined into runs, a new one starting wherever the step from the last is over `gap`. */
export const runsAcross = ({ values, gap }: RunsAcrossProps): Run[] => {
  const starts = values.flatMap((value, index) => {
    const previous = values[index - 1]
    return previous === undefined || value - previous > gap ? [index] : []
  })
  return starts.flatMap((first, nth) => {
    const from = values[first]
    const to = values[(starts[nth + 1] ?? values.length) - 1]
    return from === undefined || to === undefined ? [] : [{ from, to }]
  })
}
