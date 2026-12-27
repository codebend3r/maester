type GroupByProps<T, K> = {
  items: readonly T[]
  key: (item: T) => K
}

// `items` bucketed by `key`, each bucket in the order its items came.
export const groupBy = <T, K>({ items, key }: GroupByProps<T, K>): Map<K, T[]> =>
  items.reduce((groups, item) => {
    const k = key(item)
    const bucket = groups.get(k)
    // Added to the bucket made here rather than copied: a studio's or a library's holds thousands.
    if (!bucket) return groups.set(k, [item])
    bucket.push(item)
    return groups
  }, new Map<K, T[]>())
