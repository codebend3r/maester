import { REQUESTS_COPY, SHOWN_STATUSES, statusStandingOf } from '@raven/core'
import { describe, expect, it } from 'bun:test'

import { releaseFactOf, upcomingSaidOf } from '@/queries/upcomingFacts'
import { COPPER_RATINGS } from '@/test/ratings'

const TODAY = '2026-12-24'

const { release } = REQUESTS_COPY

describe('upcomingSaidOf', () => {
  it('says the day, every score in the order it is drawn, the notes, then where the request stands', () => {
    const [day, ...rest] = upcomingSaidOf({
      released: releaseFactOf({ released: '2026-11-24', today: TODAY }),
      ratings: COPPER_RATINGS,
      notes: [REQUESTS_COPY.kinds.movie],
      standing: statusStandingOf(SHOWN_STATUSES.downloading),
    })
    expect(day).toStartWith(`${release.out} `)
    expect(rest).toEqual([
      'Metacritic 81 out of 100',
      'Letterboxd 4.1 out of 5',
      'IMDb 7.8 out of 10',
      'TMDB 7.6 out of 10',
      REQUESTS_COPY.kinds.movie,
      REQUESTS_COPY.statuses.downloading.label,
    ])
  })

  it('says a title has no day only once that is known', () => {
    const said = (released: string | null | undefined) =>
      upcomingSaidOf({
        released: releaseFactOf({ released, today: TODAY }),
        ratings: [],
        notes: [],
        standing: null,
      })
    expect(said(null)).toEqual([release.unannounced])
    expect(said(undefined)).toEqual([])
  })
})
