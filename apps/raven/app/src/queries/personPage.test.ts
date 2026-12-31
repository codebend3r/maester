import { describe, expect, it } from 'bun:test'
import {
  AUTH_HEADERS,
  FILMOGRAPHY_STATES,
  PERSON_COPY,
  type PersonDetails,
  type TitleRequests,
} from '@raven/core'

import { personPageOf } from '@/queries/personPage'
import { itemTarget } from '@/routes'
import { NAS } from '@/test/homeServer'
import { BUSBOYS, itemApi } from '@/test/itemServer'
import { MARK_KIMBALL } from '@/test/personServer'

const COOKIE = { [AUTH_HEADERS.cookie]: 'raven_unlock=u.1' }
const pictures = { api: itemApi(), headersFor: () => COOKIE }

const TODAY = '2026-12-06'

const NO_REQUESTS: TitleRequests = {
  requests: [],
  budget: { limit: 5, left: 3, nextAt: null, isUnlimited: false },
  kinds: { movie: true, show: true },
}

const pageOf = (person: PersonDetails) =>
  personPageOf({ person, list: NO_REQUESTS, asked: null, today: TODAY, ...pictures })

describe('personPageOf', () => {
  it("heads the page with their photo, what they are known for, their life and biography, the web's", () => {
    const { hero, shelves, career, cast } = pageOf(MARK_KIMBALL)
    expect(hero).toMatchObject({
      eyebrow: `Acting · ${PERSON_COPY.titlesOnRaven(1)}`,
      title: MARK_KIMBALL.name,
      facts: ['Born May 2, 1980 in Austin, Texas, USA · 46 years old'],
      summary: MARK_KIMBALL.profile?.biography,
      notes: [],
      poster: { picture: { uri: `${NAS.origin}/api/pictures/people/1/k1`, headers: COOKIE } },
    })
    expect(shelves).toEqual([])
    expect(career?.tabs).toHaveLength(2)
    expect(cast).toEqual([])
  })

  it('says it is fetching their filmography while the server asks TMDB, counting their credits in raven', () => {
    const { hero, shelves } = pageOf({
      ...MARK_KIMBALL,
      filmography: { state: FILMOGRAPHY_STATES.pending },
    })
    expect(hero.notes).toEqual([PERSON_COPY.fetchingFilmography(MARK_KIMBALL.name)])
    expect(hero.eyebrow).toBe(PERSON_COPY.inYourLibraries(2))
    expect(shelves).toEqual([])
  })

  it('lists what raven holds of theirs by job when TMDB cannot be reached, and says so', () => {
    const { hero, shelves } = pageOf({
      ...MARK_KIMBALL,
      filmography: { state: FILMOGRAPHY_STATES.unavailable },
    })
    expect(hero.notes).toEqual([PERSON_COPY.tmdbUnreachable])
    expect(shelves.map(({ title }) => title)).toEqual([
      PERSON_COPY.groups.acting,
      PERSON_COPY.groups.directing,
    ])
    expect(shelves[0]?.cards[0]).toMatchObject({
      title: BUSBOYS.title,
      line: '2026 · Rudy',
      target: itemTarget(BUSBOYS.id),
    })
  })

  it('says nothing in raven credits them when TMDB cannot be reached and raven holds none of theirs', () => {
    const { hero } = pageOf({
      ...MARK_KIMBALL,
      filmography: { state: FILMOGRAPHY_STATES.unavailable },
      credits: [],
    })
    expect(hero.notes).toEqual([
      PERSON_COPY.tmdbUnreachable,
      PERSON_COPY.nothingCredits(MARK_KIMBALL.name),
    ])
    expect(hero.eyebrow).toBeNull()
  })

  it('says TMDB lists no titles for someone with none', () => {
    const { hero, shelves, career } = pageOf({
      ...MARK_KIMBALL,
      profile: null,
      filmography: { state: FILMOGRAPHY_STATES.ready, fetchedAt: TODAY, entries: [] },
    })
    expect(hero.notes).toEqual([PERSON_COPY.noTitles(MARK_KIMBALL.name)])
    expect(hero.facts).toEqual([])
    expect(hero.summary).toBeNull()
    expect(shelves).toEqual([])
    expect(career).toBeNull()
  })
})
