import {
  ITEM_TYPES,
  RATING_KINDS,
  RATING_SOURCES,
  type Rating,
  type RatingSource,
} from '@raven/core'
import { describe, expect, it } from 'bun:test'

import { isStatusUnder, scoreCellsOf, stripScoresOf } from '@/item/scoreCells'

type ScoreOfProps = { source: RatingSource; value: number }

const scoreOf = ({ source, value }: ScoreOfProps): Rating => ({
  source,
  kind: RATING_KINDS.audience,
  value,
  votes: null,
})

const TMDB = scoreOf({ source: RATING_SOURCES.tmdb, value: 8.5 })
const IMDB = scoreOf({ source: RATING_SOURCES.imdb, value: 9.2 })
const LETTERBOXD = scoreOf({ source: RATING_SOURCES.letterboxd, value: 8.2 })
const METACRITIC = scoreOf({ source: RATING_SOURCES.metacritic, value: 8.6 })

// A show's scores as its page's cells.
const cellsOf = (ratings: readonly Rating[]) =>
  scoreCellsOf({ type: ITEM_TYPES.show, ratings: [...ratings] })

describe('scoreCellsOf', () => {
  it('has no cells for a title with no scores, so no panel is drawn', () => {
    expect(cellsOf([])).toEqual([])
  })

  it('writes one score with its scale, its bar and what it says', () => {
    expect(cellsOf([IMDB])).toEqual([
      {
        source: RATING_SOURCES.imdb,
        figure: '9.2',
        scale: '/10',
        label: 'IMDb',
        fill: 92,
        said: 'IMDb: 9.2 out of 10. Average user rating.',
      },
    ])
  })

  it('writes each source on its own scale', () => {
    const cells = cellsOf([TMDB, IMDB, LETTERBOXD, METACRITIC])
    expect(cells.map(({ figure, scale }) => `${figure} ${scale}`)).toEqual([
      '86 /100',
      '4.1 /5',
      '9.2 /10',
      '8.5 /10',
    ])
  })

  it('orders two, three and four scores as Metascore, Letterboxd, IMDb, TMDB', () => {
    const labels = (ratings: readonly Rating[]) => cellsOf(ratings).map(({ label }) => label)
    expect(labels([TMDB, IMDB])).toEqual(['IMDb', 'TMDB'])
    expect(labels([TMDB, IMDB, METACRITIC])).toEqual(['Metascore', 'IMDb', 'TMDB'])
    expect(labels([TMDB, IMDB, LETTERBOXD, METACRITIC])).toEqual([
      'Metascore',
      'Letterboxd',
      'IMDb',
      'TMDB',
    ])
  })

  it('says what each number means', () => {
    expect(cellsOf([TMDB, IMDB, LETTERBOXD, METACRITIC]).map(({ said }) => said)).toEqual([
      'Metacritic: 86 out of 100. Weighted critic score.',
      'Letterboxd: 4.1 out of 5. Average member rating.',
      'IMDb: 9.2 out of 10. Average user rating.',
      'TMDB: 8.5 out of 10. Average user rating.',
    ])
  })

  it('shows a film, an episode and a show their scores, and a season none', () => {
    const ratings = [TMDB, IMDB]
    const counts = [ITEM_TYPES.movie, ITEM_TYPES.episode, ITEM_TYPES.show, ITEM_TYPES.season].map(
      (type) => scoreCellsOf({ type, ratings }).length,
    )
    expect(counts).toEqual([2, 2, 2, 0])
  })

  it('holds a bar inside its track', () => {
    const [over] = cellsOf([scoreOf({ source: RATING_SOURCES.tmdb, value: 12 })])
    expect(over?.fill).toBe(100)
  })
})

describe('stripScoresOf', () => {
  it("has a card's scores in the panel's order, each its number, its short name, its bar and its words", () => {
    expect(stripScoresOf([TMDB, IMDB, LETTERBOXD, METACRITIC])).toEqual([
      {
        source: RATING_SOURCES.metacritic,
        figure: '86',
        name: 'Meta',
        fill: 86,
        said: 'Metacritic 86 out of 100',
      },
      {
        source: RATING_SOURCES.letterboxd,
        figure: '4.1',
        name: 'LB',
        fill: 82,
        said: 'Letterboxd 4.1 out of 5',
      },
      {
        source: RATING_SOURCES.imdb,
        figure: '9.2',
        name: 'IMDb',
        fill: 92,
        said: 'IMDb 9.2 out of 10',
      },
      {
        source: RATING_SOURCES.tmdb,
        figure: '8.5',
        name: 'TMDB',
        fill: 85,
        said: 'TMDB 8.5 out of 10',
      },
    ])
  })

  it('leaves out a source with no score, and has none for a title still to come', () => {
    expect(stripScoresOf([TMDB, METACRITIC]).map(({ name }) => name)).toEqual(['Meta', 'TMDB'])
    expect(stripScoresOf([])).toEqual([])
  })
})

describe('isStatusUnder', () => {
  it('keeps the status panel beside up to three scores and puts it under four', () => {
    expect(isStatusUnder(cellsOf([]))).toBe(false)
    expect(isStatusUnder(cellsOf([TMDB, IMDB, METACRITIC]))).toBe(false)
    expect(isStatusUnder(cellsOf([TMDB, IMDB, LETTERBOXD, METACRITIC]))).toBe(true)
  })
})
