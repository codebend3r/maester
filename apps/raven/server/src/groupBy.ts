type GroupByProps<T, K> = {
  items: readonly T[]
  key: (item: T) => K
}

// `items` bucketed by `key`, each bucket in the order its items came.
export const groupBy = <T, K>({ items, key }: GroupByProps<T, K>): Map<K, T[]> =>
  items.reduce((groups, item) => {
    const k = key(item)
    return groups.set(k, [...(groups.get(k) ?? []), item])
  }, new Map<K, T[]>())
