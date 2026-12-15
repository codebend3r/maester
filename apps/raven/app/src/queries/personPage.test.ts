import { describe, expect, it } from 'bun:test'
import {
  AUTH_HEADERS,
  FILMOGRAPHY_DEPARTMENTS,
  FILMOGRAPHY_STATES,
  ITEM_IMAGE_KINDS,
  ITEM_TYPES,
  PERSON_COPY,
  REQUEST_STATUSES,
  type PersonDetails,
  type TitleRequests,
} from '@raven/core'

import { CARD_CHECKS } from '@/queries/cards'
import { filmographyShelvesOf, filmographyTarget, personPageOf } from '@/queries/personPage'
import { ROUTE_TARGETS, itemTarget } from '@/routes'
import { NAS } from '@/test/homeServer'
import { BUSBOYS, itemApi } from '@/test/itemServer'
import { BUSBOYS_ENTRY, LATE_SHOW, MARK_KIMBALL, NIGHT_SHIFT } from '@/test/personServer'

const COOKIE = { [AUTH_HEADERS.cookie]: 'raven_unlock=u.1' }
const pictures = { api: itemApi(), headersFor: () => COOKIE }

const TODAY = '2026-12-06'

const NO_REQUESTS: TitleRequests = {
  requests: [],
  budget: { limit: 5, left: 3, nextAt: null, isUnlimited: false },
  kinds: { movie: true, show: true },
}

const NIGHT_SHIFT_REQUESTED: TitleRequests = {
  ...NO_REQUESTS,
  requests: [
    {
      type: NIGHT_SHIFT.type,
      tmdbId: NIGHT_SHIFT.tmdbId,
      title: NIGHT_SHIFT.title,
      status: REQUEST_STATUSES.searching,
      requestedAt: '2026-11-20T15:00:00.000Z',
      isMine: true,
      isHeld: false,
      libraryItemId: null,
    },
  ],
}

const pageOf = (person: PersonDetails) =>
  personPageOf({ person, list: NO_REQUESTS, today: TODAY, ...pictures })

describe('filmographyTarget', () => {
  it('opens a title raven holds on its own page, and one it does not on its Requests page', () => {
    expect(filmographyTarget(BUSBOYS_ENTRY)).toEqual(itemTarget(BUSBOYS.id))
    expect(filmographyTarget(NIGHT_SHIFT)).toEqual({
      kind: ROUTE_TARGETS.upcoming,
      title: { type: ITEM_TYPES.movie, tmdbId: NIGHT_SHIFT.tmdbId },
    })
  })
})

describe('filmographyShelvesOf', () => {
  const shelves = filmographyShelvesOf({
    entries: [NIGHT_SHIFT, BUSBOYS_ENTRY, LATE_SHOW],
    list: NIGHT_SHIFT_REQUESTED,
    ...pictures,
  })

  it("runs the titles by kind of work in the web's tab order, each kept in the server's order", () => {
    expect(shelves.map(({ key, title }) => ({ key, title }))).toEqual([
      { key: FILMOGRAPHY_DEPARTMENTS.acting, title: PERSON_COPY.departments.acting },
      { key: FILMOGRAPHY_DEPARTMENTS.directing, title: PERSON_COPY.departments.directing },
    ])
    expect(shelves[0]?.cards.map(({ title }) => title)).toEqual([
      NIGHT_SHIFT.title,
      BUSBOYS_ENTRY.title,
    ])
    expect(shelves[1]?.cards.map(({ title }) => title)).toEqual([BUSBOYS_ENTRY.title])
  })

  it('says each title’s year, or TBA, and their parts in it under that kind of work', () => {
    expect(shelves[0]?.cards.map(({ line }) => line)).toEqual([
      `${PERSON_COPY.undated} · Cook`,
      '2026 · Rudy',
    ])
    expect(shelves[1]?.cards[0]?.line).toBe('2026 · Director')
  })

  it("wears raven's poster where it holds the title, else TMDB's through the server", () => {
    const [nightShift, busboys] = shelves[0]?.cards ?? []
    expect(nightShift?.picture).toEqual({
      uri: pictures.api.tmdbPosterSources(NIGHT_SHIFT.poster ?? '').src,
      headers: COOKIE,
    })
    expect(busboys?.picture).toEqual({
      uri:
        pictures.api.itemImageUrl({
          id: BUSBOYS.id,
          kind: ITEM_IMAGE_KINDS.poster,
          version: BUSBOYS_ENTRY.item?.posterVersion ?? null,
        }) ?? '',
      headers: COOKIE,
    })
  })

  it('checks a title raven does not hold once it is requested, and opens it where it is', () => {
    const [nightShift, busboys] = shelves[0]?.cards ?? []
    expect(nightShift?.check).toBe(CARD_CHECKS.requested)
    expect(nightShift?.target).toEqual(filmographyTarget(NIGHT_SHIFT))
    expect(busboys?.check).toBeNull()
    expect(busboys?.target).toEqual(itemTarget(BUSBOYS.id))
  })

  it('keeps the same title apart in each run it sits in', () => {
    const keys = shelves.flatMap(({ cards }) => cards.map(({ key }) => key))
    expect(new Set(keys).size).toBe(keys.length)
  })

  it('leaves the requested check off while nothing is requested', () => {
    const [unasked] = filmographyShelvesOf({
      entries: [NIGHT_SHIFT],
      list: undefined,
      ...pictures,
    })
    expect(unasked?.cards[0]?.check).toBeNull()
  })
})

describe('personPageOf', () => {
  it("heads the page with their photo, what they are known for, their life and biography, the web's", () => {
    const { hero, shelves, cast } = pageOf(MARK_KIMBALL)
    expect(hero).toMatchObject({
      eyebrow: `Acting · ${PERSON_COPY.titlesOnRaven(1)}`,
      title: MARK_KIMBALL.name,
      facts: ['Born May 2, 1980 in Austin, Texas, USA · 46 years old'],
      summary: MARK_KIMBALL.profile?.biography,
      notes: [],
      poster: { picture: { uri: `${NAS.origin}/api/pictures/people/1/k1`, headers: COOKIE } },
    })
    expect(shelves).toHaveLength(2)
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
    const { hero, shelves } = pageOf({
      ...MARK_KIMBALL,
      profile: null,
      filmography: { state: FILMOGRAPHY_STATES.ready, fetchedAt: TODAY, entries: [] },
    })
    expect(hero.notes).toEqual([PERSON_COPY.noTitles(MARK_KIMBALL.name)])
    expect(hero.facts).toEqual([])
    expect(hero.summary).toBeNull()
    expect(shelves).toEqual([])
  })
})
