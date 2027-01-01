import { Inject, Injectable } from '@nestjs/common'
import type { RequestLimits as RequestLimitsView } from '@raven/core'
import { SERVER_CONFIG, type ServerConfig } from '@/config'
import { DatabaseService } from '@/db/database'
import type { AccountKey, ByAccount } from '@/media/viewingAccountKeys'

type LimitRow = { account_id: string; daily_limit: number }

type DailyLimitRow = { daily_limit: number }

type LimitOfProps = { account: AccountKey }

type SetLimitProps = { account: string; dailyLimit: number | null }

type SetLimitParams = { account: string; dailyLimit: number }

/**
 * How many requests a day each member may make: `REQUEST_DAILY_LIMIT` for
 * everyone, unless the owner gave a member a budget of their own.
 */
@Injectable()
export class RequestLimits {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(SERVER_CONFIG) private readonly config: ServerConfig,
  ) {}

  private get db() {
    return this.database.db
  }

  // The account's daily budget: its own, else the default.
  limitOf({ account }: LimitOfProps): number {
    const own = this.db
      .prepare<ByAccount, DailyLimitRow>(
        'SELECT daily_limit FROM request_limits WHERE account_id = @account',
      )
      .get({ account })
    return own?.daily_limit ?? this.config.requests.dailyLimit
  }

  // The default budget and every member the owner set apart from it.
  list(): RequestLimitsView {
    const limits = this.db
      .prepare<[], LimitRow>(
        'SELECT account_id, daily_limit FROM request_limits ORDER BY account_id',
      )
      .all()
      .map((row) => ({ accountId: row.account_id, dailyLimit: row.daily_limit }))
    return { defaultLimit: this.config.requests.dailyLimit, limits }
  }

  // Gives the account a budget of its own, or the default again for null.
  set({ account, dailyLimit }: SetLimitProps): RequestLimitsView {
    if (dailyLimit === null) {
      this.db
        .prepare<ByAccount>('DELETE FROM request_limits WHERE account_id = @account')
        .run({ account })
      return this.list()
    }
    this.db
      .prepare<SetLimitParams>(
        `INSERT INTO request_limits (account_id, daily_limit) VALUES (@account, @dailyLimit)
         ON CONFLICT (account_id) DO UPDATE SET daily_limit = excluded.daily_limit`,
      )
      .run({ account, dailyLimit })
    return this.list()
  }
}
