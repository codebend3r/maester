import { afterEach, describe, expect, it } from 'bun:test'
import { act, render, screen } from '@testing-library/react'
import { RATING_SOURCES, type Rating } from '@raven/core'
import { ScoreRing } from '@/components/ScoreRing/ScoreRing'
import { useScoreRings } from '@/stores/scoreRings'

const RATINGS: Rating[] = [
  { source: RATING_SOURCES.metacritic, kind: 'critic', value: 7.9, votes: null },
  { source: RATING_SOURCES.tmdb, kind: 'audience', value: 8.2, votes: 1840 },
]

describe('ScoreRing', () => {
  afterEach(() => act(() => useScoreRings.getState().wear(null)))

  it('draws nothing while no listing is sorted by rating', () => {
    const { container } = render(<ScoreRing ratings={RATINGS} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('says the score of the source the listing is sorted by, and whose it is', () => {
    useScoreRings.getState().wear(RATING_SOURCES.metacritic)
    render(<ScoreRing ratings={RATINGS} />)
    expect(screen.getByText('Metacritic 79')).toBeTruthy()
  })

  it("falls back to TMDB's score where the source has none, as the sort does", () => {
    useScoreRings.getState().wear(RATING_SOURCES.letterboxd)
    render(<ScoreRing ratings={RATINGS} />)
    expect(screen.getByText('TMDB 8.2')).toBeTruthy()
  })

  it('draws nothing for a title with no score at all', () => {
    useScoreRings.getState().wear(RATING_SOURCES.metacritic)
    const { container } = render(<ScoreRing ratings={[]} />)
    expect(container).toBeEmptyDOMElement()
  })
})

describe('ScoreRing colours', () => {
  afterEach(() => act(() => useScoreRings.getState().wear(null)))

  it('wears the colour of the source the listing is rated by', () => {
    useScoreRings.getState().wear(RATING_SOURCES.metacritic)
    const { container, rerender } = render(<ScoreRing ratings={RATINGS} />)
    expect(container.querySelector('[class*="metacritic"]')).not.toBeNull()
    act(() => useScoreRings.getState().wear(RATING_SOURCES.tmdb))
    rerender(<ScoreRing ratings={RATINGS} />)
    expect(container.querySelector('[class*="metacritic"]')).toBeNull()
    expect(container.querySelector('[class*="tmdb"]')).not.toBeNull()
  })

  it("keeps that source's colour on a score TMDB stood in for", () => {
    useScoreRings.getState().wear(RATING_SOURCES.letterboxd)
    const { container } = render(<ScoreRing ratings={RATINGS} />)
    expect(container.querySelector('[class*="letterboxd"]')).not.toBeNull()
    expect(container.querySelector('[class*="tmdb"]')).toBeNull()
  })
})
