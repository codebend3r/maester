import type { CatalogVersion } from '@/db/catalogVersion'
import { keepLatest } from '@/keepLatest'

type CatalogMemoProps = {
  catalog: CatalogVersion
  // The most answers kept at once, the least recently used going first.
  maxEntries: number
}

type CatalogMemoReadProps<T> = { key: string; read: () => T }

/**
 * Answers read from the libraries, each kept by its key until the libraries change. Every caller
 * is handed the same value, so it is never changed in place, and it must not depend on who asks:
 * neither an account's viewing nor what a locked library hides belongs in one unless the key says so.
 */
export class CatalogMemo<T> {
  private readonly kept = new Map<string, T>()
  private readonly catalog: CatalogVersion
  private readonly maxEntries: number
  private version: string | null = null

  constructor({ catalog, maxEntries }: CatalogMemoProps) {
    this.catalog = catalog
    this.maxEntries = maxEntries
  }

  of({ key, read }: CatalogMemoReadProps<T>): T {
    const version = this.catalog.current()
    if (version === null) return read()
    if (version !== this.version) this.kept.clear()
    this.version = version
    const value = this.kept.get(key) ?? read()
    keepLatest({ kept: this.kept, key, value, most: this.maxEntries })
    return value
  }
}
