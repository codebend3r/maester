import type { JumpScale } from '@raven/core'

type CardPlacesProps = { sections: readonly { cards: readonly { key: string }[] }[] }

// Each card's place in the grid, counted from the first through every section.
export const cardPlacesOf = ({ sections }: CardPlacesProps): ReadonlyMap<string, number> =>
  new Map(sections.flatMap(({ cards }) => cards).map(({ key }, at) => [key, at]))

// A mark some card is under, and the place of the first.
type MarkStart = { key: string; at: number }

type MarkStartsOfProps = { jump: JumpScale; places: ReadonlyMap<string, number> }

// Where each mark's cards start in the grid, a mark with none there left out.
export const markStartsOf = ({ jump, places }: MarkStartsOfProps): readonly MarkStart[] =>
  jump.marks.flatMap(({ key }) => {
    const held = [...(jump.entries.get(key) ?? [])].flatMap((card) => places.get(card) ?? [])
    return held.length === 0 ? [] : [{ key, at: Math.min(...held) }]
  })

type MarkOfCardProps = MarkStartsOfProps & {
  // `markStartsOf` the same scale and places, which stay as the remote moves from card to card.
  starts: readonly MarkStart[]
  // The card asked about; null for the grid's first.
  card: string | null
}

/**
 * The mark a card stands under: the one that names it, else the last to start at or before it,
 * since a paged listing's marks name only their first card. Null while no mark has a card.
 */
export const markOfCard = ({ jump, places, starts, card }: MarkOfCardProps): string | null => {
  const named = jump.marks.find(
    ({ key }) => card !== null && (jump.entries.get(key)?.has(card) ?? false),
  )
  if (named !== undefined) return named.key
  const at = (card === null ? null : places.get(card)) ?? 0
  const reached = starts.filter((start) => start.at <= at)
  const latest = reached.reduce<MarkStart | null>(
    (last, start) => (last === null || start.at >= last.at ? start : last),
    null,
  )
  return latest?.key ?? starts[0]?.key ?? null
}

/**
 * What tells one scale's rail from another's. The rail hands its focus guide the mark to land on,
 * and a guide handed a mark that has just gone takes the app down, so new marks are a new rail.
 */
export const railKeyOf = (jump: JumpScale): string =>
  [jump.field, ...jump.marks.map(({ key }) => key)].join('|')
