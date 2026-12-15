import type { DesignToken } from '@raven/core'

// One of a design page's token groups: its name, the tokens it has, and how each is drawn.
export type TokenGroupOf<Sample> = {
  name: string
  has: (token: DesignToken) => boolean
  sample: (name: string) => Sample
}

type TokenRowOf<Sample> = DesignToken & { sample: Sample }

export type GroupedTokensOf<Sample> = Array<{ name: string; rows: Array<TokenRowOf<Sample>> }>

type GroupTokensProps<Sample> = {
  tokens: readonly DesignToken[]
  groups: ReadonlyArray<TokenGroupOf<Sample>>
}

/**
 * The tokens in the groups a design page shows, in the groups' order, each with how it is drawn.
 * A token joins the first group that has it and is left out when none does; an empty group is
 * left out too.
 */
export const groupTokens = <Sample>({
  tokens,
  groups,
}: GroupTokensProps<Sample>): GroupedTokensOf<Sample> => {
  const rows = tokens.reduce<Array<Array<TokenRowOf<Sample>>>>(
    (grouped, token) => {
      const index = groups.findIndex((group) => group.has(token))
      const group = groups[index]
      if (!group) return grouped
      return grouped.with(index, [
        ...(grouped[index] ?? []),
        { ...token, sample: group.sample(token.name) },
      ])
    },
    groups.map(() => []),
  )
  return groups
    .map((group, index) => ({ name: group.name, rows: rows[index] ?? [] }))
    .filter((group) => group.rows.length > 0)
}

type SectionNumberProps = {
  // The sections' ids in the order the page draws them.
  order: readonly string[]
  id: string
}

// A section's place on a design page, two digits: 01 for the first.
export const sectionNumber = ({ order, id }: SectionNumberProps): string =>
  String(order.indexOf(id) + 1).padStart(2, '0')
