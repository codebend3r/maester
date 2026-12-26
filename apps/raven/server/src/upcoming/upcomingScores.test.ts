import {
  ITEM_TYPES,
  type MatchItemType,
  RATING_KINDS,
  RATING_SOURCES,
  type Rating,
} from '@raven/core'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { SCORE_ANSWERS, type ScoreAnswer, type ScoreTitle } from '@/metadata/scoreSources'
import { manualClock } from '@/test/clock'
import { testDatabase } from '@/test/database'
import { SCORES_WAIT_MS, type ScoreAsk, UpcomingScores } from '@/upcoming/upcomingScores'

const DAY_MS = 24 * 60 * 60 * 1000

// Metascores out of 100, by the id a source is asked by.
type Metascores = Record<string, number>

// What a source does instead of answering from its Metascores: fail, or wait until let go.
type Answering = (title: ScoreTitle) => Promise<ScoreAnswer>

type SetUpProps = {
  // MDBList's Metascores by request key; a title left out is one MDBList does not know. No MDBList key when absent.
  mdblist?: Metascores
  // OMDb's Metascores by IMDb id.
  omdb?: Metascores
  // The IMDb id TMDB gives each TMDB id; one left out has none.
  imdbIds?: Record<string, string>
  hasOmdbKey?: boolean
  dailyLimit?: number
  omdbAnswering?: Answering
  mdblistAnswering?: Answering
}

const DATED = '2026-10-01'

type AskOfProps = { type: MatchItemType; tmdbId: string; released?: string | null }

const askOf = ({ type, tmdbId, released = DATED }: AskOfProps): ScoreAsk => ({
  type,
  tmdbId,
  released,
  ratings: [],
})

const movie = (tmdbId: string): ScoreAsk => askOf({ type: ITEM_TYPES.movie, tmdbId })

const show = (tmdbId: string): ScoreAsk => askOf({ type: ITEM_TYPES.show, tmdbId })

const metacriticOf = (score: number | undefined): ScoreAnswer =>
  score === undefined ? [] : [{ source: RATING_SOURCES.metacritic, value: score / 10, votes: null }]

type ScoredAsk = Awaited<ReturnType<UpcomingScores['scored']>>[number]

// Each title's request key and Metascore, for those with one.
const scoresIn = (titles: readonly ScoredAsk[]) =>
  Object.fromEntries(
    titles.flatMap(({ type, tmdbId, metacritic }) =>
      metacritic === null ? [] : [[`${type}:${tmdbId}`, metacritic]],
    ),
  )

describe('UpcomingScores', () => {
  const database = testDatabase('raven-upcoming-scores-')
  beforeAll(() => database.open())
  afterAll(() => database.close())
  beforeEach(() => database.get().db.exec('DELETE FROM upcoming_scores'))

  const setUp = ({
    mdblist,
    omdb = {},
    imdbIds = {},
    hasOmdbKey = true,
    dailyLimit = 1000,
    omdbAnswering,
    mdblistAnswering,
  }: SetUpProps) => {
    const asked: { mdblist: string[]; tmdb: string[]; omdb: string[] } = {
      mdblist: [],
      tmdb: [],
      omdb: [],
    }
    const { clock, advance } = manualClock()
    advance(Date.parse('2026-11-10T15:00:00Z'))
    const scores = new UpcomingScores(
      database.get(),
      {
        enabled: () => mdblist !== undefined,
        lookUp: async (title) => {
          const key = `${title.type}:${title.tmdbId}`
          asked.mdblist.push(key)
          if (mdblistAnswering) return mdblistAnswering(title)
          const score = mdblist?.[key]
          return score === undefined ? SCORE_ANSWERS.unknown : metacriticOf(score)
        },
      },
      {
        enabled: () => hasOmdbKey,
        lookUp: async (title) => {
          asked.omdb.push(title.imdbId ?? '')
          if (omdbAnswering) return omdbAnswering(title)
          return metacriticOf(omdb[title.imdbId ?? ''])
        },
      },
      {
        imdbIdOf: async ({ tmdbId }) => {
          asked.tmdb.push(tmdbId)
          return imdbIds[tmdbId] ?? null
        },
      },
      clock,
      { omdbDailyLimit: dailyLimit },
    )
    return { scores, asked, advance }
  }

  it('asks MDBList by TMDB id for the movies and shows that are out alone, and keeps what it answers', async () => {
    const { scores, asked } = setUp({ mdblist: { 'movie:1': 78, 'show:2': 64 } })
    const asks = [
      movie('1'),
      show('2'),
      askOf({ type: ITEM_TYPES.movie, tmdbId: '3', released: '2026-12-25' }),
      askOf({ type: ITEM_TYPES.movie, tmdbId: '4', released: null }),
    ]
    expect(scoresIn(await scores.scored(asks))).toEqual({ 'movie:1': 78, 'show:2': 64 })
    expect(asked).toEqual({ mdblist: ['movie:1', 'show:2'], tmdb: [], omdb: [] })
    expect(scoresIn(await scores.scored(asks))).toEqual({ 'movie:1': 78, 'show:2': 64 })
    expect(asked.mdblist).toHaveLength(2)
  })

  describe('every score', () => {
    const TMDB: Rating = {
      source: RATING_SOURCES.tmdb,
      kind: RATING_KINDS.audience,
      value: 7.6,
      votes: 210,
    }
    const METACRITIC: Rating = {
      source: RATING_SOURCES.metacritic,
      kind: RATING_KINDS.critic,
      value: 8.1,
      votes: null,
    }
    const LETTERBOXD: Rating = {
      source: RATING_SOURCES.letterboxd,
      kind: RATING_KINDS.audience,
      value: 8.2,
      votes: 90,
    }
    const IMDB: Rating = {
      source: RATING_SOURCES.imdb,
      kind: RATING_KINDS.audience,
      value: 7.8,
      votes: 1200,
    }
    const rated = (ask: ScoreAsk): ScoreAsk => ({ ...ask, ratings: [TMDB] })

    // MDBList's answer with all three of its scores, in an order of its own.
    const answerAll = async (): Promise<ScoreAnswer> => [
      { source: RATING_SOURCES.imdb, value: 7.8, votes: 1200 },
      { source: RATING_SOURCES.letterboxd, value: 8.2, votes: 90 },
      { source: RATING_SOURCES.metacritic, value: 8.1, votes: null },
    ]

    it('is kept from the one answer and set beside what TMDB gave, in the panel order', async () => {
      const { scores, asked } = setUp({ mdblist: {}, mdblistAnswering: answerAll })
      const all = [METACRITIC, LETTERBOXD, IMDB, TMDB]
      const [first] = await scores.scored([rated(movie('1'))])
      expect(first?.ratings).toEqual(all)
      const page = await scores.scoresOf({ ...rated(movie('1')), imdbId: null })
      expect(page).toEqual({ metacritic: 81, ratings: all })
      expect(asked.mdblist).toEqual(['movie:1'])
    })

    it('is what TMDB gave alone while no source knows the title, and nothing for one still to come', async () => {
      const { scores } = setUp({ mdblist: {}, hasOmdbKey: false })
      const soon = rated(askOf({ type: ITEM_TYPES.show, tmdbId: '3', released: '2026-12-25' }))
      const read = await scores.scored([rated(show('2')), soon])
      expect(read.map(({ ratings }) => ratings)).toEqual([[TMDB], []])
    })

    it('is the Metascore and TMDB for a title the last release scored, asked no sooner for it', async () => {
      database
        .get()
        .db.prepare(
          `INSERT INTO upcoming_scores (type, tmdb_id, imdb_id, metacritic, checked_at)
           VALUES ('movie', '1', NULL, 81, '2026-11-09T00:00:00.000Z')`,
        )
        .run()
      const { scores, asked } = setUp({ mdblist: {}, mdblistAnswering: answerAll })
      const [first] = await scores.scored([rated(movie('1'))])
      expect(first?.ratings).toEqual([METACRITIC, TMDB])
      expect(asked.mdblist).toEqual([])
    })
  })

  it('asks OMDb for a movie MDBList does not know, and never for a show', async () => {
    const { scores, asked } = setUp({ mdblist: {}, imdbIds: { '1': 'tt1' }, omdb: { tt1: 71 } })
    expect(scoresIn(await scores.scored([movie('1'), show('2')]))).toEqual({ 'movie:1': 71 })
    expect(asked.tmdb).toEqual(['1'])
    expect(asked.omdb).toEqual(['tt1'])
  })

  it('without MDBList asks OMDb by the IMDb id TMDB gives for movies, and nothing for shows', async () => {
    const { scores, asked } = setUp({ imdbIds: { '1': 'tt1', '2': 'tt2' }, omdb: { tt1: 78 } })
    expect(scoresIn(await scores.scored([movie('1'), show('2')]))).toEqual({ 'movie:1': 78 })
    expect(asked).toEqual({ mdblist: [], tmdb: ['1'], omdb: ['tt1'] })
  })

  it('asks again three days on while a title has no score, and a month on once it has one', async () => {
    const omdb: Metascores = { tt1: 70 }
    const { scores, asked, advance } = setUp({ imdbIds: { '1': 'tt1', '2': 'tt2' }, omdb })
    const asks = [movie('1'), movie('2')]
    await scores.scored(asks)
    omdb.tt1 = 74
    omdb.tt2 = 61
    advance(3 * DAY_MS)
    expect(scoresIn(await scores.scored(asks))).toEqual({ 'movie:1': 70, 'movie:2': 61 })
    expect(asked.tmdb.toSorted()).toEqual(['1', '2'])
    advance(27 * DAY_MS)
    expect(scoresIn(await scores.scored(asks))).toEqual({ 'movie:1': 74, 'movie:2': 61 })
  })

  it('takes the IMDb id a title page has, and asks OMDb nothing for a title with none', async () => {
    const { scores, asked } = setUp({ omdb: { tt9: 90 } })
    expect((await scores.scoresOf({ ...movie('9'), imdbId: 'tt9' })).metacritic).toBe(90)
    expect((await scores.scoresOf({ ...movie('8'), imdbId: null })).metacritic).toBeNull()
    expect(asked.tmdb).toEqual([])
    expect(asked.omdb).toEqual(['tt9'])
  })

  it('asks nothing with no key, and spends no more than a quarter of OMDb a day', async () => {
    const off = setUp({ imdbIds: { '1': 'tt1' }, hasOmdbKey: false })
    expect(scoresIn(await off.scores.scored([movie('1'), show('2')]))).toEqual({})
    expect(off.asked).toEqual({ mdblist: [], tmdb: [], omdb: [] })
    const { scores, asked } = setUp({
      imdbIds: { '1': 'tt1', '2': 'tt2', '3': 'tt3' },
      dailyLimit: 8,
    })
    await scores.scored([movie('1'), movie('2'), movie('3')])
    expect(asked.omdb).toHaveLength(2)
  })

  it('keeps nothing for a failure, and asks again next time', async () => {
    const state = { isDown: true }
    const { scores } = setUp({
      imdbIds: { '1': 'tt1', '2': 'tt2' },
      omdbAnswering: async ({ imdbId }) => {
        if (state.isDown) throw new Error('OMDb could not be reached.')
        return metacriticOf(imdbId === 'tt1' ? 65 : undefined)
      },
    })
    const asks = [movie('1'), movie('2')]
    expect(scoresIn(await scores.scored(asks))).toEqual({})
    state.isDown = false
    expect(scoresIn(await scores.scored(asks))).toEqual({ 'movie:1': 65 })
  })

  it('asks about two titles at once across every request, and once for a title two requests share', async () => {
    const gate = { open: () => {} }
    const held = new Promise<void>((resolve) => {
      gate.open = resolve
    })
    const flight = { now: 0, most: 0 }
    const { scores, asked } = setUp({
      imdbIds: { '1': 'tt1', '2': 'tt2', '3': 'tt3' },
      omdbAnswering: async () => {
        flight.now += 1
        flight.most = Math.max(flight.most, flight.now)
        await held
        flight.now -= 1
        return metacriticOf(50)
      },
    })
    const first = scores.scored([movie('1'), movie('2')])
    const second = scores.scored([movie('2'), movie('3')])
    await new Promise((resolve) => setTimeout(resolve, 0))
    gate.open()
    expect(scoresIn(await first)).toEqual({ 'movie:1': 50, 'movie:2': 50 })
    expect(scoresIn(await second)).toEqual({ 'movie:2': 50, 'movie:3': 50 })
    expect(flight.most).toBe(2)
    expect(asked.omdb.toSorted()).toEqual(['tt1', 'tt2', 'tt3'])
  })

  it('answers after a short wait with what it has, and keeps a score that lands later for the next', async () => {
    const gate = { open: () => {} }
    const answer = new Promise<void>((resolve) => {
      gate.open = resolve
    })
    const { scores, advance } = setUp({
      imdbIds: { '1': 'tt1' },
      omdbAnswering: async () => {
        await answer
        return metacriticOf(88)
      },
    })
    const waiting = scores.scored([movie('1')])
    await Promise.resolve()
    advance(SCORES_WAIT_MS)
    expect(scoresIn(await waiting)).toEqual({})
    gate.open()
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(scoresIn(await scores.scored([movie('1')]))).toEqual({ 'movie:1': 88 })
  })
})
