import { describe, expect, it } from 'bun:test'
import {
  ACTING_JOBS,
  CREDIT_JOBS,
  FILMOGRAPHY_DEPARTMENTS,
  FILMOGRAPHY_STATES,
  ITEM_TYPES,
  type FilmographyCredit,
  type FilmographyEntry,
  type PersonDetails,
  type PersonMatch,
  type PersonProfile,
} from '@/contract'
import {
  PERSON_COPY,
  ageOn,
  creditGroupsOf,
  dayWordsOf,
  heldOnOpening,
  isOnlySelf,
  jobLineOf,
  lifeLineOf,
  localDayOf,
  personEyebrowOf,
  searchedPeopleOf,
  shownFilmography,
  workShelvesOf,
} from '@/people'
import { itemSummary } from '@/test/fixtures'

const MATRIX = itemSummary({ id: 1, title: 'The Matrix', year: 1999 })
const SHOW = itemSummary({ id: 4, type: ITEM_TYPES.show, title: 'Severance', year: 2022 })

const profile = (overrides: Partial<PersonProfile> = {}): PersonProfile => ({
  imdbId: null,
  birthday: null,
  deathday: null,
  placeOfBirth: null,
  biography: null,
  knownFor: null,
  ...overrides,
})

const credit = (overrides: Partial<FilmographyCredit> = {}): FilmographyCredit => ({
  department: FILMOGRAPHY_DEPARTMENTS.acting,
  role: null,
  episodes: null,
  isSelf: false,
  ...overrides,
})

const entry = (overrides: Partial<FilmographyEntry> = {}): FilmographyEntry => ({
  type: ITEM_TYPES.movie,
  tmdbId: '603',
  title: 'The Matrix',
  year: 1999,
  released: '1999-03-31',
  poster: null,
  credits: [credit({ role: 'Neo' })],
  item: null,
  ...overrides,
})

// Held, acted in and produced.
const HELD = entry({
  credits: [credit({ role: 'Neo' }), credit({ department: FILMOGRAPHY_DEPARTMENTS.producing })],
  item: MATRIX,
})
// Not held, and only as themselves.
const TALK_SHOW = entry({
  type: ITEM_TYPES.show,
  tmdbId: '1',
  title: 'The Late Show',
  credits: [credit({ role: 'Himself', isSelf: true })],
})
// Not held, written.
const SCREENPLAY = entry({
  tmdbId: '2',
  title: 'Bram',
  credits: [credit({ department: FILMOGRAPHY_DEPARTMENTS.writing })],
})

const person = (overrides: Partial<PersonDetails> = {}): PersonDetails => ({
  id: 1,
  tmdbId: '6384',
  name: 'Keanu Reeves',
  photoVersion: null,
  profile: profile({ knownFor: 'Acting' }),
  filmography: {
    state: FILMOGRAPHY_STATES.ready,
    fetchedAt: '2026-12-01T00:00:00.000Z',
    entries: [HELD, TALK_SHOW, SCREENPLAY],
  },
  credits: [
    { item: MATRIX, job: CREDIT_JOBS.cast, role: 'Neo' },
    { item: MATRIX, job: CREDIT_JOBS.producer, role: 'Producer' },
  ],
  ...overrides,
})

describe('ACTING_JOBS', () => {
  it('holds the cast and the guest stars, and no crew', () => {
    expect([...ACTING_JOBS]).toEqual([CREDIT_JOBS.cast, CREDIT_JOBS.guest])
  })
})

describe('ageOn', () => {
  it('counts whole years, a birthday not yet come not included', () => {
    expect(ageOn({ birthday: '2000-11-21', on: '2026-10-17' })).toBe(25)
    expect(ageOn({ birthday: '2000-11-21', on: '2026-11-21' })).toBe(26)
    expect(ageOn({ birthday: '1956-07-09', on: '2026-07-08' })).toBe(69)
  })

  it('counts a Feb 29 birthday as not yet come on Feb 28, and come on Mar 1', () => {
    expect(ageOn({ birthday: '2000-02-29', on: '2026-02-28' })).toBe(25)
    expect(ageOn({ birthday: '2000-02-29', on: '2026-03-01' })).toBe(26)
    expect(ageOn({ birthday: '2000-02-29', on: '2028-02-29' })).toBe(28)
  })

  it('is null for a day before the birthday', () => {
    expect(ageOn({ birthday: '2000-11-21', on: '2000-11-20' })).toBeNull()
    expect(ageOn({ birthday: '2000-11-21', on: '1999-12-31' })).toBeNull()
    expect(ageOn({ birthday: '2000-11-21', on: '2000-11-21' })).toBe(0)
  })

  it('is null for a missing or malformed date', () => {
    expect(ageOn({ birthday: null, on: '2026-10-17' })).toBeNull()
    expect(ageOn({ birthday: '2000-11-21', on: null })).toBeNull()
    expect(ageOn({ birthday: '2000-11', on: '2026-10-17' })).toBeNull()
    expect(ageOn({ birthday: '2000', on: '2026-10-17' })).toBeNull()
    expect(ageOn({ birthday: '2000-11-21', on: 'yesterday' })).toBeNull()
  })
})

describe('dayWordsOf', () => {
  it('writes a day as the reader does, on that day whatever the time zone', () => {
    expect(dayWordsOf('2000-11-21')).toBe('November 21, 2000')
    expect(dayWordsOf('November')).toBeNull()
  })
})

describe('localDayOf', () => {
  it('names the day as `YYYY-MM-DD`, padded', () => {
    expect(localDayOf(new Date(2026, 0, 5, 12))).toBe('2026-01-05')
  })
})

describe('lifeLineOf', () => {
  const today = '2026-10-17'

  it('says when and where they were born and their age now', () => {
    expect(
      lifeLineOf({
        profile: profile({ birthday: '2000-11-21', placeOfBirth: 'Santa Monica, California, USA' }),
        today: '2026-12-06',
      }),
    ).toBe('Born November 21, 2000 in Santa Monica, California, USA · 26 years old')
  })

  it('leaves out what TMDB does not say', () => {
    expect(lifeLineOf({ profile: null, today })).toBeNull()
    expect(lifeLineOf({ profile: profile(), today })).toBeNull()
    expect(lifeLineOf({ profile: profile({ birthday: '1964' }), today })).toBeNull()
    expect(lifeLineOf({ profile: profile({ birthday: '1964-09-02' }), today })).toBe(
      'Born September 2, 1964 · 62 years old',
    )
  })

  it('counts one year as one, and no age from a birthday after today', () => {
    expect(lifeLineOf({ profile: profile({ birthday: '2025-01-01' }), today })).toBe(
      'Born January 1, 2025 · 1 year old',
    )
    expect(lifeLineOf({ profile: profile({ birthday: '2027-01-01' }), today })).toBe(
      'Born January 1, 2027',
    )
  })

  it('says when they died, and leaves the day out when it cannot be read', () => {
    expect(
      lifeLineOf({ profile: profile({ birthday: '1930-08-25', deathday: '2020-10-31' }), today }),
    ).toBe('Born August 25, 1930 · Died October 31, 2020, aged 90')
    expect(
      lifeLineOf({ profile: profile({ birthday: '1930-08-25', deathday: '1920-01-01' }), today }),
    ).toBe('Born August 25, 1930 · Died January 1, 1920')
    expect(
      lifeLineOf({ profile: profile({ birthday: '1930-08-25', deathday: 'soon' }), today }),
    ).toBe('Born August 25, 1930')
  })
})

describe('shownFilmography', () => {
  it('hides appearances as themselves, and keeps every kind of work for no department', () => {
    expect(
      shownFilmography({
        entries: [HELD, TALK_SHOW, SCREENPLAY],
        department: null,
        isSelfShown: false,
      }).map(({ title }) => title),
    ).toEqual([HELD.title, SCREENPLAY.title])
  })

  it('keeps only the credits in the department, dropping an entry left with none', () => {
    const [held, ...rest] = shownFilmography({
      entries: [HELD, TALK_SHOW, SCREENPLAY],
      department: FILMOGRAPHY_DEPARTMENTS.producing,
      isSelfShown: true,
    })
    expect(held?.credits).toEqual([credit({ department: FILMOGRAPHY_DEPARTMENTS.producing })])
    expect(rest).toEqual([])
  })

  it('shows appearances as themselves when asked', () => {
    expect(shownFilmography({ entries: [TALK_SHOW], department: null, isSelfShown: true })).toEqual(
      [TALK_SHOW],
    )
  })
})

describe('isOnlySelf and heldOnOpening', () => {
  it('hides appearances as themselves beside other work, and counts what raven holds of the rest', () => {
    expect(isOnlySelf([HELD, TALK_SHOW, SCREENPLAY])).toBe(false)
    expect(heldOnOpening([HELD, TALK_SHOW, SCREENPLAY])).toBe(1)
  })

  it('shows them when they are all there is', () => {
    expect(isOnlySelf([TALK_SHOW])).toBe(true)
    expect(heldOnOpening([{ ...TALK_SHOW, item: SHOW }])).toBe(1)
    expect(heldOnOpening([])).toBe(0)
  })
})

describe('creditGroupsOf', () => {
  it('groups by job, keeping an item once per group', () => {
    const groups = creditGroupsOf([
      { item: MATRIX, job: CREDIT_JOBS.cast, role: 'Neo' },
      { item: MATRIX, job: CREDIT_JOBS.producer, role: 'Producer' },
      { item: SHOW, job: CREDIT_JOBS.guest, role: 'Himself' },
      { item: SHOW, job: CREDIT_JOBS.cast, role: 'Himself' },
    ])
    expect(groups.map((group) => [group.title, group.credits.length])).toEqual([
      [PERSON_COPY.groups.acting, 2],
      [PERSON_COPY.groups.producing, 1],
    ])
  })
})

describe('personEyebrowOf', () => {
  it('says what they are known for and how many titles raven holds once the filmography is in', () => {
    expect(personEyebrowOf(person())).toBe(`Acting · ${PERSON_COPY.titlesOnRaven(1)}`)
    expect(personEyebrowOf(person({ profile: null }))).toBe(PERSON_COPY.titlesOnRaven(1))
  })

  it('counts the credits in raven until then, and says nothing with none', () => {
    const pending = { state: FILMOGRAPHY_STATES.pending } as const
    expect(personEyebrowOf(person({ filmography: pending }))).toBe(PERSON_COPY.inYourLibraries(2))
    expect(personEyebrowOf(person({ filmography: pending, credits: [] }))).toBeNull()
    expect(
      personEyebrowOf(
        person({
          profile: null,
          filmography: { state: FILMOGRAPHY_STATES.ready, fetchedAt: '', entries: [] },
        }),
      ),
    ).toBeNull()
  })
})

describe('people a search found by name', () => {
  const { acting, directing, producing } = FILMOGRAPHY_DEPARTMENTS

  const match = (overrides: Partial<PersonMatch> = {}): PersonMatch => ({
    id: 7,
    name: 'Christopher Nolan',
    photoVersion: null,
    titles: 3,
    work: [
      { department: directing, titles: 2, items: [MATRIX] },
      { department: producing, titles: 1, items: [MATRIX] },
    ],
    ...overrides,
  })

  it('leaves out anyone who only wrote, and everyone until the search answers', () => {
    expect(searchedPeopleOf(undefined)).toEqual([])
    expect(searchedPeopleOf([match(), match({ id: 8, work: [] })]).map(({ id }) => id)).toEqual([7])
  })

  it('says what they do, the most of it first', () => {
    expect(jobLineOf(match())).toBe('Director, producer')
    expect(jobLineOf({ work: [{ department: acting, titles: 1, items: [] }] })).toBe('Actor')
  })

  it("shelves the three best matches' titles, one shelf for each kind of work", () => {
    const people = [1, 2, 3, 4].map((id) => match({ id, name: `Person ${id}` }))
    const shelves = workShelvesOf(people)
    expect(shelves.map(({ personId }) => personId)).toEqual([1, 1, 2, 2, 3, 3])
    expect(shelves.slice(0, 2)).toEqual([
      {
        key: 'person:1:directing',
        personId: 1,
        department: 'directing',
        title: 'Directed by Person 1',
        titles: 2,
        seeAll: 'See all 2',
        items: [MATRIX],
      },
      {
        key: 'person:1:producing',
        personId: 1,
        department: 'producing',
        title: 'Produced by Person 1',
        titles: 1,
        seeAll: 'See all',
        items: [MATRIX],
      },
    ])
  })
})
