import { Inject, Injectable } from '@nestjs/common'
import type { MatchItemType } from '@raven/core'
import { CLOCK, type Clock, withinDeadline } from '@/clock'
import { TmdbClient, TmdbError } from '@/metadata/tmdbClient'
import type { MatchFacts } from '@/metadata/tmdbShapes'

const DAY_MS = 24 * 60 * 60 * 1000
const MOST_KEPT = 500

// Nothing for details TMDB could not give; any other error is a bug, and goes on.
const unlessTmdbFailed = (error: unknown): null => {
  if (error instanceof TmdbError) return null
  throw error
}

type MatchFactsCacheReadProps = {
  type: MatchItemType
  tmdbIds: readonly string[]
  deadlineMs: number
}

type MatchFactsCacheOneProps = {
  type: MatchItemType
  tmdbId: string
}

/**
 * The details Fix match's confidence reads, kept in memory a day so a
 * search asked again costs TMDB nothing. The oldest goes past 500.
 */
@Injectable()
export class MatchFactsCache {
  private readonly kept = new Map<string, { facts: MatchFacts; at: number }>()

  constructor(
    @Inject(TmdbClient) private readonly tmdb: TmdbClient,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /**
   * Each result's details, by TMDB id, read together: those that arrive
   * within `deadlineMs`. One TMDB cannot give is left out, and so is one
   * still on its way, which is kept when it lands, for the next search.
   */
  async read({
    type,
    tmdbIds,
    deadlineMs,
  }: MatchFactsCacheReadProps): Promise<Map<string, MatchFacts>> {
    const read = new Map<string, MatchFacts>()
    const work = Promise.all(
      tmdbIds.map(async (tmdbId) => {
        const facts = await this.one({ type, tmdbId }).catch(unlessTmdbFailed)
        if (facts != null) read.set(tmdbId, facts)
      }),
    )
    await withinDeadline({ work, ms: deadlineMs, clock: this.clock })
    // A copy in the order asked, since a read that lands later still sets `read`.
    return new Map(
      tmdbIds.flatMap((tmdbId) => {
        const facts = read.get(tmdbId)
        return facts === undefined ? [] : [[tmdbId, facts] as const]
      }),
    )
  }

  private async one({ type, tmdbId }: MatchFactsCacheOneProps): Promise<MatchFacts> {
    const key = `${type}:${tmdbId}`
    const kept = this.kept.get(key)
    if (kept != null && this.clock.now() - kept.at < DAY_MS) return kept.facts
    const facts = await this.tmdb.matchFacts({ type, tmdbId })
    this.kept.delete(key)
    this.kept.set(key, { facts, at: this.clock.now() })
    const [oldest] = this.kept.keys()
    if (this.kept.size > MOST_KEPT && oldest != null) this.kept.delete(oldest)
    return facts
  }
}
