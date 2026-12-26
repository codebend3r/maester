import { Inject, Injectable, Logger } from '@nestjs/common'
import {
  ITEM_TYPES,
  RATING_KINDS,
  RATING_SOURCES,
  type Rating,
  inSourceOrder,
  isRating,
  listOf,
  metascoreRatingsOf,
  requestKeyOf,
  scoreFigure,
} from '@raven/core'
import { CLOCK, type Clock, utcDayOf, withinDeadline } from '@/clock'
import { SERVER_CONFIG, type ServerConfig } from '@/config'
import { DatabaseService } from '@/db/database'
import { parseJsonAs } from '@/db/json'
import { DailyBudget } from '@/metadata/dailyBudget'
import { MdblistClient } from '@/metadata/mdblistClient'
import { OmdbClient } from '@/metadata/omdbClient'
import {
  SCORE_ANSWERS,
  type ScoreAnswer,
  type ScoreSource,
  type ScoreTitle,
} from '@/metadata/scoreSources'
import { type ScoreLink, askScoreChain } from '@/metadata/scoreChain'
import { TmdbClient } from '@/metadata/tmdbClient'
import { createGate } from '@/work/concurrency'
import { messageOf } from '@shared/server'

/**
 * The share of OMDb's daily calls Requests may spend, so the libraries'
 * ratings, which share the key and its limit, still fill.
 */
const OMDB_SHARE = 0.25

// How many titles are asked about at once, across every request.
const AT_ONCE = 2

// How long a request waits for the scores it asked for before answering with what it has; the rest land for the next.
export const SCORES_WAIT_MS = 2_000

const DAY_MS = 24 * 60 * 60 * 1000

/**
 * When a title is asked about again: soon while it has no score, since
 * critics review around a release, and after a month once it has one.
 */
const RECHECK_MS = { unscored: 3 * DAY_MS, scored: 30 * DAY_MS } as const

// A title to score: a movie or show by its TMDB id, the day it came out, and the ratings TMDB's own answer gave already.
export type ScoreAsk = Pick<ScoreTitle, 'type' | 'tmdbId'> & {
  released: string | null
  ratings: readonly Rating[]
}

// A title page's title, whose IMDb id TMDB's details gave already: null when it has none.
type DetailsAsk = ScoreAsk & Pick<ScoreTitle, 'imdbId'>

/**
 * What a title that is out is rated: its Metascore, or null while it has
 * none, and every score it has, the Metascore among them, in a ratings
 * panel's order. A title still to come has neither.
 */
export type TitleScores = { metacritic: number | null; ratings: Rating[] }

type Scored<Title extends ScoreAsk> = Omit<Title, keyof TitleScores> & TitleScores

type ScoreRow = {
  type: ScoreTitle['type']
  tmdb_id: string
  imdb_id: string | null
  metacritic: number | null
  // A JSON list of its IMDb and Letterboxd scores; null when the release that asked kept none.
  audience_ratings: string | null
  checked_at: string
}

// A title to ask about, and where its IMDb id comes from should OMDb be asked.
type Lookup = { ask: ScoreAsk; imdbIdOf: () => Promise<string | null> }

// A title being asked about, with what is kept for it.
type Asking = Lookup & { row: ScoreRow | null }

type AskAboutProps = { due: readonly Lookup[]; kept: ReadonlyMap<string, ScoreRow> }

type AskOmdbProps = Pick<Asking, 'ask' | 'imdbIdOf'> & { keptImdbId: string | null }

type StoreProps = { ask: ScoreAsk; imdbId: string | null; answer: ScoreAnswer }

type ScoresOfProps = { ask: ScoreAsk; kept: ReadonlyMap<string, ScoreRow> }

// The Metascore out of 100 in a source's answer, or null when it has none.
const metascoreIn = (answer: ScoreAnswer): number | null => {
  if (answer === SCORE_ANSWERS.unknown) return null
  const metacritic = answer.find(({ source }) => source === RATING_SOURCES.metacritic)
  if (metacritic === undefined) return null
  return Number(scoreFigure({ ...metacritic, kind: RATING_KINDS.critic }))
}

// The audience scores in a source's answer, IMDb's and Letterboxd's; none for a title it does not know.
const audienceRatingsIn = (answer: ScoreAnswer): Rating[] =>
  answer === SCORE_ANSWERS.unknown
    ? []
    : answer
        .filter(({ source }) => source !== RATING_SOURCES.metacritic)
        .map((score) => ({ ...score, kind: RATING_KINDS.audience }))

const isRatings = listOf(isRating)

// Every score kept for a title: its Metascore, then its audience scores.
const keptRatingsOf = ({ metacritic, audience_ratings }: ScoreRow): Rating[] => [
  ...metascoreRatingsOf(metacritic),
  ...(audience_ratings === null
    ? []
    : (parseJsonAs({ json: audience_ratings, guard: isRatings }) ?? [])),
]

/**
 * The scores of Requests' titles that are out: the Metascore, IMDb's and
 * Letterboxd's in the one answer a source gives, beside TMDB's own, which
 * comes with the title. MDBList is asked first, by TMDB id, and has them
 * for shows as well as movies; OMDb is asked for a movie MDBList cannot be
 * asked about or does not know, by the IMDb id TMDB's external ids give,
 * and never for a show, which it has no Metascore for. Each is kept in
 * `upcoming_scores`, so a title is asked about once and again only when
 * due; a title still to come is never asked about. Both sources' keys and
 * daily limits are the libraries' ratings', and Requests spends at most a
 * quarter of OMDb's calls a day. With no source to ask, a source's day
 * spent or a call failing, titles keep the scores already kept and the rest
 * have none.
 */
@Injectable()
export class UpcomingScores {
  private readonly log = new Logger(UpcomingScores.name)
  private readonly budget: DailyBudget
  private readonly gate = createGate({ limit: AT_ONCE })
  // Each title being asked about, by request key, so two requests share one ask.
  private readonly underway = new Map<string, Promise<void>>()

  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(MdblistClient) private readonly mdblist: Pick<ScoreSource, 'enabled' | 'lookUp'>,
    @Inject(OmdbClient) private readonly omdb: Pick<ScoreSource, 'enabled' | 'lookUp'>,
    @Inject(TmdbClient) private readonly tmdb: Pick<TmdbClient, 'imdbIdOf'>,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(SERVER_CONFIG) config: Pick<ServerConfig, 'omdbDailyLimit'>,
  ) {
    this.budget = new DailyBudget({
      limit: Math.max(1, Math.floor(config.omdbDailyLimit * OMDB_SHARE)),
    })
  }

  // `titles` each with its scores, what TMDB gave among them, after asking about those due for up to `SCORES_WAIT_MS`. Never rejects.
  async scored<Title extends ScoreAsk>(titles: readonly Title[]): Promise<Scored<Title>[]> {
    const kept = await this.keptAfterAsking(
      titles.map((ask) => ({ ask, imdbIdOf: () => this.tmdb.imdbIdOf(ask) })),
    )
    return titles.map((title) => ({ ...title, ...this.scoresIn({ ask: title, kept }) }))
  }

  // A title page's scores, as `scored` finds them. Never rejects.
  async scoresOf({ imdbId, ...ask }: DetailsAsk): Promise<TitleScores> {
    const kept = await this.keptAfterAsking([{ ask, imdbIdOf: async () => imdbId }])
    return this.scoresIn({ ask, kept })
  }

  // A title's scores from what is kept for it and what TMDB gave; none for one still to come.
  private scoresIn({ ask, kept }: ScoresOfProps): TitleScores {
    if (!this.isOut(ask)) return { metacritic: null, ratings: [] }
    const row = kept.get(requestKeyOf(ask)) ?? null
    const ratings = [...(row === null ? [] : keptRatingsOf(row)), ...ask.ratings]
    return { metacritic: row?.metacritic ?? null, ratings: inSourceOrder(ratings) }
  }

  // Whether a title has come out, by today's day in UTC.
  private isOut({ released }: ScoreAsk): boolean {
    return released !== null && released <= utcDayOf(this.clock.now())
  }

  // What is kept for the titles in `lookups` that are out, after asking about the ones due for up to `SCORES_WAIT_MS`.
  private async keptAfterAsking(
    lookups: readonly Lookup[],
  ): Promise<ReadonlyMap<string, ScoreRow>> {
    const out = lookups.filter(({ ask }) => this.isOut(ask))
    const asks = out.map(({ ask }) => ask)
    const kept = this.keptOf(asks)
    const due = out.filter(
      ({ ask }) => this.canAsk(ask) && this.isDue(kept.get(requestKeyOf(ask)) ?? null),
    )
    if (due.length === 0) return kept
    await withinDeadline({
      work: this.askAbout({ due, kept }),
      ms: SCORES_WAIT_MS,
      clock: this.clock,
    })
    return this.keptOf(asks)
  }

  // Asks about each of `due`, sharing an ask already underway, `AT_ONCE` at a time across every request. Never rejects.
  private async askAbout({ due, kept }: AskAboutProps): Promise<void> {
    await Promise.all(
      due.map((lookup) =>
        this.asking({ ...lookup, row: kept.get(requestKeyOf(lookup.ask)) ?? null }),
      ),
    )
  }

  // One title's ask: the one underway, or a new one in the gate's turn. Never rejects.
  private asking(asking: Asking): Promise<void> {
    const key = requestKeyOf(asking.ask)
    const underway = this.underway.get(key)
    if (underway !== undefined) return underway
    const asked = this.gate
      .run(() => this.askOne(asking))
      .catch((error: unknown) => {
        this.log.warn(`No scores for ${key}: ${messageOf(error)}`)
      })
      .finally(() => this.underway.delete(key))
    this.underway.set(key, asked)
    return asked
  }

  // Whether any source can be asked about `ask` now.
  private canAsk(ask: ScoreAsk): boolean {
    return this.mdblist.enabled() || this.canAskOmdb(ask)
  }

  // Whether OMDb can be asked about `ask` now: a movie, with OMDb's key usable and calls left, and Requests' share not spent.
  private canAskOmdb({ type }: ScoreAsk): boolean {
    return type === ITEM_TYPES.movie && this.omdb.enabled() && this.budget.left() > 0
  }

  /**
   * One title's scores: from MDBList by TMDB id, else, for a movie, from
   * OMDb by IMDb id. MDBList's answer is kept when OMDb is not asked after it.
   */
  private async askOne({ ask, row, imdbIdOf }: Asking): Promise<void> {
    const keptImdbId = row?.imdb_id ?? null
    const mdblist: ScoreLink = {
      canAsk: () => this.mdblist.enabled(),
      ask: () => this.mdblist.lookUp({ type: ask.type, tmdbId: ask.tmdbId, imdbId: keptImdbId }),
    }
    const omdb: ScoreLink = {
      canAsk: () => this.canAskOmdb(ask),
      ask: () => this.askOmdb({ ask, keptImdbId, imdbIdOf }),
    }
    const last = (await askScoreChain([mdblist, omdb])).at(-1)
    if (last?.link !== mdblist || last.answer === null) return
    this.store({ ask, imdbId: keptImdbId, answer: last.answer })
  }

  // OMDb's answer for a movie by its IMDb id, kept; null when the share was spent meanwhile and nothing was asked.
  private async askOmdb({ ask, keptImdbId, imdbIdOf }: AskOmdbProps): Promise<ScoreAnswer | null> {
    const imdbId = keptImdbId ?? (await imdbIdOf())
    if (imdbId === null) {
      this.store({ ask, imdbId, answer: SCORE_ANSWERS.unknown })
      return SCORE_ANSWERS.unknown
    }
    // While TMDB answered, another title's call may have spent the share.
    if (!this.canAskOmdb(ask)) return null
    this.budget.spend()
    const answer = await this.omdb.lookUp({ type: ask.type, tmdbId: ask.tmdbId, imdbId })
    this.store({ ask, imdbId, answer })
    return answer
  }

  // Whether a title is to be asked about: never yet, or not since its wait ran out.
  private isDue(row: ScoreRow | null): boolean {
    if (row === null) return true
    const wait = row.metacritic === null ? RECHECK_MS.unscored : RECHECK_MS.scored
    return this.clock.now() - Date.parse(row.checked_at) >= wait
  }

  // What is kept for each of `asks`, by request key, read in one statement.
  private keptOf(asks: readonly ScoreAsk[]): ReadonlyMap<string, ScoreRow> {
    if (asks.length === 0) return new Map()
    const rows = this.database.db
      .prepare<[string], ScoreRow>(
        `SELECT s.type, s.tmdb_id, s.imdb_id, s.metacritic, s.audience_ratings, s.checked_at
           FROM upcoming_scores s
           JOIN json_each(?) asked
             ON s.type = json_extract(asked.value, '$.type')
            AND s.tmdb_id = json_extract(asked.value, '$.tmdbId')`,
      )
      .all(JSON.stringify(asks.map(({ type, tmdbId }) => ({ type, tmdbId }))))
    return new Map(rows.map((row) => [requestKeyOf({ type: row.type, tmdbId: row.tmdb_id }), row]))
  }

  private store({ ask, imdbId, answer }: StoreProps): void {
    this.database.db
      .prepare<[string, string, string | null, number | null, string, string]>(
        `INSERT INTO upcoming_scores
           (type, tmdb_id, imdb_id, metacritic, audience_ratings, checked_at)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT (type, tmdb_id) DO UPDATE SET
           imdb_id = excluded.imdb_id, metacritic = excluded.metacritic,
           audience_ratings = excluded.audience_ratings, checked_at = excluded.checked_at`,
      )
      .run(
        ask.type,
        ask.tmdbId,
        imdbId,
        metascoreIn(answer),
        JSON.stringify(audienceRatingsIn(answer)),
        new Date(this.clock.now()).toISOString(),
      )
  }
}
