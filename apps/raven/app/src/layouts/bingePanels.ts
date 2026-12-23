// How many times a closed panel's width the open one has.
const OPEN_SHARE = 3.7

type PanelWidthsOfProps = { width: number; count: number; gap: number }

type PanelWidths = { open: number; closed: number }

/**
 * How wide the open panel stands and each closed one: together with the gaps they fill `width`.
 * The closed ones are rounded down, as tvOS lays them out, and the open one takes what is over.
 */
export const panelWidthsOf = ({ width, count, gap }: PanelWidthsOfProps): PanelWidths => {
  const closedCount = Math.max(count - 1, 0)
  const room = width - gap * closedCount
  const closed = Math.floor(room / (OPEN_SHARE + closedCount))
  return { open: room - closed * closedCount, closed }
}
