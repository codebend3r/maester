import { Inject, Injectable } from '@nestjs/common'
import { ITEM_TYPES, type SeasonEntry } from '@raven/core'
import { CatalogMemo } from '@/db/catalogMemo'
import { DatabaseService } from '@/db/database'
import { groupBy } from '@/groupBy'
import { MediaRepository } from '@/media/mediaRepository'
import { fileWatched } from '@/media/mediaSql'
import type { AccountKey, ByAccount } from '@/media/viewingAccountKeys'
import { MetadataRepository } from '@/metadata/metadataRepository'

// How many libraries' seasons are remembered.
const LIBRARIES_KEPT = 8

// A season of a show, by its number.
type SeasonOf = { showId: number; season: number }

// A season a library holds, and how many of its episodes are on disk.
export type SeasonOnDisk = SeasonOf & { episodes: number }

type NextFile = SeasonOf & { mediaId: number }

type SeasonsRead = {
  libraryId: number
  seasons: readonly SeasonOnDisk[]
  account: AccountKey
}

const keyOf = ({ showId, season }: SeasonOf): string => `${showId}.${season}`

const showIdsOf = (seasons: readonly SeasonOf[]): number[] => [
  ...new Set(seasons.map(({ showId }) => showId)),
]

// A TV library's seasons: which ones it holds, the same for every account, and their cards.
@Injectable()
export class SeasonListings {
  private readonly held: CatalogMemo<ReadonlyMap<number, readonly SeasonOnDisk[]>>

  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(MetadataRepository) private readonly metadata: MetadataRepository,
    @Inject(MediaRepository) private readonly media: MediaRepository,
  ) {
    this.held = new CatalogMemo({ catalog: database.catalog, maxEntries: LIBRARIES_KEPT })
  }

  // Every season a library holds an episode of, by its show, in the order a show lists them.
  byShow(libraryId: number): ReadonlyMap<number, readonly SeasonOnDisk[]> {
    return this.held.of({
      key: String(libraryId),
      read: () => groupBy({ items: this.onDisk(libraryId), key: ({ showId }) => showId }),
    })
  }

  /**
   * Each show's seasons by number, its specials last. A file matched to the
   * season alone, as a daily show's is when its episode was not found, counts
   * as one of its episodes. The CROSS JOIN starts from the library's files, by
   * index, and `INDEXED BY` keeps the climb off the titles' rows, as
   * `ItemStudios.held` does.
   */
  private onDisk(libraryId: number): SeasonOnDisk[] {
    return this.database.db
      .prepare<[number], SeasonOnDisk>(
        `SELECT s.parent_id AS showId, s.number AS season,
                COUNT(DISTINCT CASE WHEN e.type = '${ITEM_TYPES.season}' THEN -m.id ELSE e.id END)
                  AS episodes
           FROM media m
           CROSS JOIN media_items mi ON mi.media_id = m.id
           JOIN items e INDEXED BY items_lineage
             ON e.id = mi.item_id AND e.type IN ('${ITEM_TYPES.episode}', '${ITEM_TYPES.season}')
           JOIN items s INDEXED BY items_lineage
             ON s.id = CASE WHEN e.type = '${ITEM_TYPES.season}' THEN e.id ELSE e.parent_id END
          WHERE m.library_id = ? AND s.parent_id IS NOT NULL AND s.number IS NOT NULL
          GROUP BY s.parent_id, s.number
          ORDER BY s.parent_id, s.number = 0, s.number`,
      )
      .all(libraryId)
  }

  /**
   * `seasons` as the Seasons view shows them, in the order given: each with
   * its show, as the library shows it, and the file Play starts.
   */
  entries({ libraryId, seasons, account }: SeasonsRead): SeasonEntry[] {
    if (seasons.length === 0) return []
    const nextIds = this.nextIds({ libraryId, seasons, account })
    const wanted = seasons.flatMap((season) => nextIds.get(keyOf(season)) ?? [])
    const files = new Map(
      this.media.getMany({ ids: wanted, account }).map((item) => [item.id, item]),
    )
    const shows = this.metadata.summaries({ ids: showIdsOf(seasons), libraryId })
    return seasons.flatMap((entry): SeasonEntry[] => {
      const show = shows.get(entry.showId)
      if (!show) return []
      const nextId = nextIds.get(keyOf(entry))
      return [
        {
          show,
          season: entry.season,
          episodes: entry.episodes,
          next: (nextId === undefined ? null : files.get(nextId)) ?? null,
        },
      ]
    })
  }

  /**
   * What Play starts in each season of the shows `seasons` are of, by `keyOf`:
   * its first episode not yet watched, else its first. The files matched to
   * the season alone come before its episodes, by title.
   */
  private nextIds({ libraryId, seasons, account }: SeasonsRead): ReadonlyMap<string, number> {
    const rows = this.database.db
      .prepare<[ByAccount, string, number], NextFile>(
        `WITH seasons AS (
           SELECT id, parent_id AS show_id, number FROM items
            WHERE parent_id IN (SELECT value FROM json_each(?))),
         held AS (
           SELECT s.show_id, s.number AS season, e.id AS item_id, e.id AS episode_id,
                  e.number AS episode_number
             FROM seasons s JOIN items e ON e.parent_id = s.id
           UNION ALL
           SELECT show_id, number, id, NULL, NULL FROM seasons),
         files AS (
           SELECT h.show_id, h.season, h.episode_number, m.id AS media_id,
                  COALESCE(h.episode_id, -m.id) AS episode_id,
                  CASE WHEN h.episode_id IS NULL THEN m.title END AS title,
                  COALESCE(m.width * m.height, 0) AS pixels,
                  ${fileWatched('m')} AS watched
             FROM held h
             JOIN media_items mi ON mi.item_id = h.item_id
             JOIN media m ON m.id = mi.media_id
             JOIN libraries l ON l.id = m.library_id
            WHERE +m.library_id = ?),
         episodes AS (
           SELECT *, MAX(watched) OVER (PARTITION BY episode_id) AS episode_watched FROM files),
         ranked AS (
           SELECT show_id, season, media_id,
                  ROW_NUMBER() OVER (
                    PARTITION BY show_id, season
                    ORDER BY episode_watched, episode_number, title COLLATE NOCASE, pixels DESC,
                             media_id
                  ) AS rank
             FROM episodes)
         SELECT show_id AS showId, season, media_id AS mediaId FROM ranked WHERE rank = 1`,
      )
      .all({ account }, JSON.stringify(showIdsOf(seasons)), libraryId)
    return new Map(rows.map((row) => [keyOf(row), row.mediaId]))
  }
}
