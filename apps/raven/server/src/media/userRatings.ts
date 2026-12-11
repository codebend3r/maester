import { Inject, Injectable } from '@nestjs/common'
import { DatabaseService } from '@/db/database'
import { FAVOURITE_OUTCOMES, type FavouriteOutcome } from '@/media/favouriteOutcomes'
import type { AccountKey, ByAccount } from '@/media/viewingAccountKeys'
import { MetadataRepository } from '@/metadata/metadataRepository'

type UserRatingsRatingOfProps = { itemId: number; account: AccountKey }

type UserRatingsSetProps = { itemId: number; rating: number | null; account: AccountKey }

/**
 * The mark each account gives a title, from 0 to 100, one a title: a movie,
 * a show, a season or an episode. Giving one again replaces it, and taking
 * one back always goes through.
 */
@Injectable()
export class UserRatings {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(MetadataRepository) private readonly metadata: MetadataRepository,
  ) {}

  private get db() {
    return this.database.db
  }

  // `account`'s mark for the title, or null with none.
  ratingOf({ itemId, account }: UserRatingsRatingOfProps): number | null {
    return (
      this.db
        .prepare<[ByAccount, number], { value: number }>(
          'SELECT value FROM user_ratings WHERE account_id = @account AND item_id = ?',
        )
        .get({ account }, itemId)?.value ?? null
    )
  }

  // Missing when no such title is there to mark; taking a mark back always goes through.
  set({ itemId, rating, account }: UserRatingsSetProps): FavouriteOutcome {
    return this.db.transaction((): FavouriteOutcome => {
      if (rating === null) {
        this.db
          .prepare('DELETE FROM user_ratings WHERE account_id = @account AND item_id = ?')
          .run({ account }, itemId)
        return FAVOURITE_OUTCOMES.done
      }
      if (this.metadata.get(itemId) == null) return FAVOURITE_OUTCOMES.missing
      this.db
        .prepare(
          `INSERT INTO user_ratings (account_id, item_id, value, rated_at) VALUES (@account, ?, ?, ?)
           ON CONFLICT (account_id, item_id) DO UPDATE
             SET value = excluded.value, rated_at = excluded.rated_at`,
        )
        .run({ account }, itemId, rating, new Date().toISOString())
      return FAVOURITE_OUTCOMES.done
    })()
  }
}
