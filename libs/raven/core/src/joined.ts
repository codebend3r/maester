type Parts = readonly (string | null)[]

type JoinedOrNullProps = { parts: Parts; separator: string }

// The parts that say something, neither missing nor empty.
export const saidOf = (parts: Parts): string[] =>
  parts.filter((part): part is string => part !== null && part !== '')

// The parts that say something, joined as one line; null when none does.
export const joinedOrNull = ({ parts, separator }: JoinedOrNullProps): string | null => {
  const said = saidOf(parts)
  return said.length === 0 ? null : said.join(separator)
}
