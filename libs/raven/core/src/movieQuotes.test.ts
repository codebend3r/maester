import { describe, expect, it } from 'bun:test'
import { MOVIE_QUOTES, pickLoadingQuote } from '@/movieQuotes'

const MIN_QUOTES = 200
const MAX_QUOTES = 300
const MAX_PER_MOVIE = 3
const FIRST_TALKIE = 1927

describe('movie quotes', () => {
  it('holds between two and three hundred lines', () => {
    expect(MOVIE_QUOTES.length).toBeGreaterThanOrEqual(MIN_QUOTES)
    expect(MOVIE_QUOTES.length).toBeLessThanOrEqual(MAX_QUOTES)
  })

  it('takes no more than three lines from one film', () => {
    const films = MOVIE_QUOTES.map(({ movie, year }) => `${movie} ${year}`)
    const overLimit = films.filter(
      (film) => films.filter((other) => other === film).length > MAX_PER_MOVIE,
    )
    expect(overLimit).toEqual([])
  })

  it('never repeats a line', () => {
    expect(new Set(MOVIE_QUOTES.map(({ quote }) => quote)).size).toBe(MOVIE_QUOTES.length)
  })

  it('gives every line a film and a year from the talkies on', () => {
    const currentYear = new Date().getFullYear()
    expect(
      MOVIE_QUOTES.filter(
        ({ quote, movie, year }) =>
          !quote.trim() || !movie.trim() || year < FIRST_TALKIE || year > currentYear,
      ),
    ).toEqual([])
  })

  it('keeps every line in release order', () => {
    const years = MOVIE_QUOTES.map(({ year }) => year)
    expect(years).toEqual(years.toSorted((a, b) => a - b))
  })

  it('writes no em or en dashes', () => {
    expect(
      MOVIE_QUOTES.filter(({ quote, movie }) => /[\u2013\u2014]/.test(`${quote}${movie}`)),
    ).toEqual([])
  })
})

describe('pickLoadingQuote', () => {
  const first = MOVIE_QUOTES[0]
  const last = MOVIE_QUOTES[MOVIE_QUOTES.length - 1]

  it('picks the first quote at the bottom of the range', () => {
    expect(pickLoadingQuote({ random: () => 0 }).credit).toBe(`${first.movie} \u00b7 ${first.year}`)
  })

  it('stays in the list when the random number reaches 1', () => {
    expect(pickLoadingQuote({ random: () => 1 }).credit).toBe(`${last.movie} \u00b7 ${last.year}`)
  })

  it('turns straight apostrophes typographic', () => {
    expect(pickLoadingQuote({ random: () => 0 }).line).toBe(
      'Wait a minute, wait a minute. You ain\u2019t heard nothin\u2019 yet!',
    )
  })
})
