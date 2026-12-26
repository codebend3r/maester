import { afterEach, describe, expect, it } from 'bun:test'
import { cleanup, render, screen, within } from '@testing-library/react'
import { RATING_KINDS, RATING_SOURCES, type Rating } from '@raven/core'
import { RatingStrip } from '@/components/RatingPanel/RatingStrip'

const ALL: Rating[] = [
  { source: RATING_SOURCES.tmdb, kind: RATING_KINDS.audience, value: 7.6, votes: 210 },
  { source: RATING_SOURCES.imdb, kind: RATING_KINDS.audience, value: 7.8, votes: 1200 },
  { source: RATING_SOURCES.letterboxd, kind: RATING_KINDS.audience, value: 8.2, votes: 90 },
  { source: RATING_SOURCES.metacritic, kind: RATING_KINDS.critic, value: 8.1, votes: null },
]

describe('RatingStrip', () => {
  afterEach(cleanup)

  it('draws every score in the panel order, named in short and read out in full', () => {
    render(<RatingStrip ratings={ALL} />)
    const items = within(screen.getByRole('list', { name: 'Ratings' })).getAllByRole('listitem')
    expect(items.map((item) => [...item.children].map((part) => part.textContent))).toEqual([
      ['Metacritic 81 out of 100', '81', '', 'Meta'],
      ['Letterboxd 4.1 out of 5', '4.1', '', 'LB'],
      ['IMDb 7.8 out of 10', '7.8', '', 'IMDb'],
      ['TMDB 7.6 out of 10', '7.6', '', 'TMDB'],
    ])
  })

  it('draws the scores there are, and nothing at all with none', () => {
    render(<RatingStrip ratings={ALL.slice(0, 1)} />)
    expect(screen.getAllByRole('listitem')).toHaveLength(1)
    cleanup()
    const { container } = render(<RatingStrip ratings={[]} />)
    expect(container).toBeEmptyDOMElement()
  })
})
