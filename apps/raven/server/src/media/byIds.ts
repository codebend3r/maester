type ByIdsProps<T> = { ids: readonly number[]; entries: readonly T[]; idOf: (entry: T) => number }

// `entries` in the order of `ids`; an id with no entry is left out.
export const byIds = <T>({ ids, entries, idOf }: ByIdsProps<T>): T[] => {
  const found = new Map(entries.map((entry) => [idOf(entry), entry]))
  return ids.flatMap((id) => found.get(id) ?? [])
}
