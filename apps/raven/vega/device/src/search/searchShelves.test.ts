import { describe, expect, it } from 'bun:test'

import {
  CREDIT_JOBS,
  FILMOGRAPHY_DEPARTMENTS,
  HOME_SHELF_TYPES,
  type HomeShelf,
  type PersonMatch,
} from '@raven/core'
import { summaryFor } from '@raven/native/testing'

import { SCREEN_KINDS } from '@/navigation/screens'
import { creditShelvesOf, foundShelvesOf } from '@/search/searchShelves'

const DUNE = summaryFor({ id: 70, title: 'Dune', year: 2021 })

const DIRECTOR: PersonMatch = {
  id: 12,
  name: 'Denis Villeneuve',
  photoVersion: null,
  titles: 1,
  work: [
    { department: FILMOGRAPHY_DEPARTMENTS.directing, titles: 57, items: [DUNE] },
    { department: FILMOGRAPHY_DEPARTMENTS.producing, titles: 1, items: [DUNE] },
  ],
}

describe('what a search found, as shelves', () => {
  it('shelves the people, then their titles by what they do, each card with a key of its own', () => {
    const shelves = foundShelvesOf({ titles: [], libraries: [], people: [DIRECTOR] })
    expect(shelves.map(({ title, person }) => ({ title, person }))).toEqual([
      { title: 'People', person: null },
      {
        title: 'Directed by Denis Villeneuve',
        person: { id: 12, department: FILMOGRAPHY_DEPARTMENTS.directing, seeAll: 'See all 57' },
      },
      {
        title: 'Produced by Denis Villeneuve',
        person: { id: 12, department: FILMOGRAPHY_DEPARTMENTS.producing, seeAll: 'See all' },
      },
    ])
    expect(shelves[0]?.cards).toEqual([
      {
        key: 'person:12',
        title: 'Denis Villeneuve',
        job: 'Director, producer',
        picture: null,
        opens: {
          kind: SCREEN_KINDS.person,
          personId: 12,
          department: FILMOGRAPHY_DEPARTMENTS.directing,
          leftFrom: null,
        },
      },
    ])
    const keys = shelves.flatMap(({ cards }) => cards.map(({ key }) => key))
    expect(new Set(keys).size).toBe(keys.length)
    expect(shelves[1]?.cards[0]?.opens).toEqual({ kind: SCREEN_KINDS.item, itemId: DUNE.id })
  })

  it('still finds people where the search by title failed', () => {
    const shelves = foundShelvesOf({ titles: undefined, libraries: [], people: [DIRECTOR] })
    expect(shelves[0]?.title).toBe('People')
  })

  it('has no shelf for a library that is not listed, nor for people until they are read', () => {
    const unlisted: HomeShelf = { type: HOME_SHELF_TYPES.shows, libraryId: 9, shows: [] }
    expect(foundShelvesOf({ titles: [unlisted], libraries: [], people: undefined })).toEqual([])
  })
})

describe("a person's titles, as shelves", () => {
  it('has a shelf for each kind of work', () => {
    const shelves = creditShelvesOf({
      credits: [
        { item: DUNE, job: CREDIT_JOBS.director, role: null },
        { item: DUNE, job: CREDIT_JOBS.writer, role: null },
      ],
    })
    expect(shelves.map(({ title }) => title)).toEqual(['Directing', 'Writing'])
  })
})
