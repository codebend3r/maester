type KeepLatestProps<K, V> = {
  kept: Map<K, V>
  key: K
  value: V
  // The most entries kept at once.
  most: number
}

/**
 * Keeps `value` as the latest entry of `kept`, and past `most` drops the one kept longest ago: a
 * Map holds its keys in the order they were set, so that is its first.
 */
export const keepLatest = <K, V>({ kept, key, value, most }: KeepLatestProps<K, V>): void => {
  kept.delete(key)
  kept.set(key, value)
  const [oldest] = kept.keys()
  if (kept.size > most && oldest !== undefined) kept.delete(oldest)
}
