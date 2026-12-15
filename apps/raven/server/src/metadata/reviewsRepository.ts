import { Inject, Injectable } from '@nestjs/common'
import type { Review } from '@raven/core'
import type Sqlite from 'better-sqlite3'
import { DatabaseService } from '@/db/database'
import { PictureVersions } from '@/metadata/pictureVersions'
import type { FetchedItem } from '@/metadata/tmdbShapes'

type ReviewRow = {
  id: number
  author: string
  avatar: string | null
  rating: number | null
  content: string
  url: string
  written_at: string
}

type ReviewsRepositoryReplaceProps = { itemId: number; reviews: FetchedItem['reviews'] }

// The reviews TMDB members wrote of each item, kept under their TMDB id.
@Injectable()
export class ReviewsRepository {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(PictureVersions) private readonly pictureVersions: PictureVersions,
  ) {}

  private get db(): Sqlite.Database {
    return this.database.db
  }

  /**
   * Replaces an item's reviews with what TMDB lists now; a review TMDB moved
   * to this item comes with it. The caller's transaction holds it.
   */
  replace({ itemId, reviews }: ReviewsRepositoryReplaceProps): void {
    this.db.prepare('DELETE FROM reviews WHERE item_id = ?').run(itemId)
    const review = this.db.prepare(
      `INSERT INTO reviews (item_id, tmdb_id, author, avatar, rating, content, url, written_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (tmdb_id) DO UPDATE SET
         item_id = excluded.item_id, author = excluded.author, avatar = excluded.avatar,
         rating = excluded.rating, content = excluded.content, url = excluded.url,
         written_at = excluded.written_at`,
    )
    reviews.forEach((entry) =>
      review.run(
        itemId,
        entry.tmdbId,
        entry.author,
        entry.avatar,
        entry.rating,
        entry.content,
        entry.url,
        entry.writtenAt,
      ),
    )
  }

  // An item's reviews by TMDB members, newest first, at most ten.
  reviews(itemId: number): Review[] {
    return this.db
      .prepare<[number], ReviewRow>(
        `SELECT id, author, avatar, rating, content, url, written_at FROM reviews
          WHERE item_id = ? ORDER BY written_at DESC, id DESC LIMIT 10`,
      )
      .all(itemId)
      .map((row) => ({
        id: row.id,
        author: row.author,
        avatarVersion: this.pictureVersions.avatar({ id: row.id, avatar: row.avatar }),
        rating: row.rating,
        content: row.content,
        url: row.url,
        writtenAt: row.written_at,
      }))
  }

  // A reviewer's avatar path on TMDB, or null.
  avatar(reviewId: number): string | null {
    return (
      this.db
        .prepare<[number], { avatar: string | null }>('SELECT avatar FROM reviews WHERE id = ?')
        .get(reviewId)?.avatar ?? null
    )
  }
}
