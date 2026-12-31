import { Inject, Injectable } from '@nestjs/common'
import { type TitleRequestAsk, requestKeyOf } from '@raven/core'
import { DatabaseService } from '@/db/database'
import type { Viewer } from '@/lock/lockService'

type ItemsOfProps = { asks: readonly TitleRequestAsk[]; viewer: Pick<Viewer, 'seenItems'> }

type HoldingOfProps = { ask: TitleRequestAsk; viewer: Pick<Viewer, 'seenItems'> }

// Whether Raven holds a title, as one viewer may know it.
export const LIBRARY_HOLDINGS = { seen: 'seen', hidden: 'hidden', none: 'none' } as const

export type LibraryHolding =
  | { kind: typeof LIBRARY_HOLDINGS.seen; itemId: number }
  // Only a library locked to the viewer holds it, which they are not to be told.
  | { kind: typeof LIBRARY_HOLDINGS.hidden }
  | { kind: typeof LIBRARY_HOLDINGS.none }

// Which movies and shows raven holds already, by their TMDB ids.
@Injectable()
export class LibraryTitles {
  constructor(@Inject(DatabaseService) private readonly database: DatabaseService) {}

  // The library's item for each title of `asks` some library holds, under core's `requestKeyOf` keys.
  private storedOf(asks: readonly TitleRequestAsk[]): Map<string, number> {
    const statement = this.database.db.prepare<[string, string], { id: number }>(
      'SELECT id FROM items WHERE type = ? AND tmdb_id = ? LIMIT 1',
    )
    return new Map(
      asks.flatMap((ask): [string, number][] => {
        const item = statement.get(ask.type, ask.tmdbId)
        return item === undefined ? [] : [[requestKeyOf(ask), item.id]]
      }),
    )
  }

  // The titles of `asks` some library holds, as core's `requestKeyOf` keys.
  heldOf(asks: readonly TitleRequestAsk[]): Set<string> {
    return new Set(this.storedOf(asks).keys())
  }

  /**
   * The library's item for each title of `asks` the viewer sees in a library.
   * One held only by a library locked to them is left out, as if no library
   * held it, since its page would not open.
   */
  itemsOf({ asks, viewer }: ItemsOfProps): Map<string, number> {
    const stored = this.storedOf(asks)
    const seen = viewer.seenItems([...stored.values()])
    return new Map([...stored].filter(([, itemId]) => seen.has(itemId)))
  }

  // How Raven holds one title, for this viewer.
  holdingOf({ ask, viewer }: HoldingOfProps): LibraryHolding {
    const itemId = this.storedOf([ask]).get(requestKeyOf(ask))
    if (itemId === undefined) return { kind: LIBRARY_HOLDINGS.none }
    return viewer.seenItems([itemId]).has(itemId)
      ? { kind: LIBRARY_HOLDINGS.seen, itemId }
      : { kind: LIBRARY_HOLDINGS.hidden }
  }
}
