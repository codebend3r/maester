import { describe, expect, it } from 'bun:test'

import {
  FILMOGRAPHY_DEPARTMENTS,
  type FilmographyEntry,
  ITEM_TYPES,
  REQUEST_STATUSES,
  type TitleRequests,
  filmTabsOf,
  timelineTitlesOf,
} from '@raven/core'
import { summaryFor } from '@raven/native/testing'

import { SCREEN_KINDS } from '@/navigation/screens'
import { lineRowsOf, posterRowsOf, rowLeftFrom } from '@/person/careerRows'

const { acting, directing } = FILMOGRAPHY_DEPARTMENTS

const ARGO: FilmographyEntry = {
  type: ITEM_TYPES.movie,
  tmdbId: '1',
  title: 'Argo',
  year: 2012,
  released: '2012-10-12',
  poster: '/argo.jpg',
  item: summaryFor({ id: 70, title: 'Argo', year: 2012 }),
  credits: [
    { department: acting, role: 'Tony Mendez', episodes: null, isSelf: false },
    { department: directing, role: 'Director', episodes: null, isSelf: false },
  ],
}

const GONE_GIRL: FilmographyEntry = {
  type: ITEM_TYPES.movie,
  tmdbId: '2',
  title: 'Gone Girl',
  year: 2014,
  released: '2014-10-03',
  poster: '/gone-girl.jpg',
  item: null,
  credits: [{ department: acting, role: 'Nick Dunne', episodes: null, isSelf: false }],
}

const ENTRIES = [GONE_GIRL, ARGO]

const REQUESTED: TitleRequests = {
  budget: { limit: 5, left: 3, nextAt: null, isUnlimited: false },
  kinds: { movie: true, show: true },
  requests: [
    {
      type: GONE_GIRL.type,
      tmdbId: GONE_GIRL.tmdbId,
      title: GONE_GIRL.title,
      status: REQUEST_STATUSES.searching,
      requestedAt: '2026-11-20T15:00:00.000Z',
      isMine: true,
      isHeld: false,
      libraryItemId: null,
    },
  ],
}

describe('lineRowsOf', () => {
  it('runs from the oldest, directed over the line and acted in under it', () => {
    const [row] = lineRowsOf({ titles: timelineTitlesOf(ENTRIES), list: REQUESTED })
    expect(row?.hasAbove).toBe(true)
    expect(row?.cards).toMatchObject([
      {
        title: 'Argo',
        when: '2012',
        isBelow: false,
        fact: 'Directed',
        plate: 'as Tony Mendez',
        isRequested: false,
        opens: { kind: SCREEN_KINDS.item, itemId: 70 },
      },
      {
        title: 'Gone Girl',
        when: '2014',
        isBelow: true,
        fact: 'as Nick Dunne',
        plate: null,
        isRequested: true,
        opens: { kind: SCREEN_KINDS.requestTitle, ask: { type: ITEM_TYPES.movie, tmdbId: '2' } },
      },
    ])
  })

  it('carries on under itself, leaving no room over a run with nothing there', () => {
    const entries = Array.from({ length: 9 }, (_, index) => ({ ...GONE_GIRL, tmdbId: `${index}` }))
    const rows = lineRowsOf({ titles: timelineTitlesOf(entries), list: undefined })
    expect(rows.map(({ cards }) => cards.length)).toEqual([8, 1])
    expect(rows.every(({ hasAbove }) => !hasAbove)).toBe(true)
  })
})

describe('posterRowsOf', () => {
  it('shows one kind of work, each title with its year and their part', () => {
    const [acted] = posterRowsOf({ tabs: filmTabsOf(ENTRIES), department: acting, list: undefined })
    expect(acted?.cards.map(({ title, line }) => ({ title, line }))).toEqual([
      { title: 'Gone Girl', line: '2014 · Nick Dunne' },
      { title: 'Argo', line: '2012 · Tony Mendez' },
    ])
    const [directed] = posterRowsOf({
      tabs: filmTabsOf(ENTRIES),
      department: directing,
      list: undefined,
    })
    expect(directed?.cards.map(({ title }) => title)).toEqual(['Argo'])
  })
})

describe('rowLeftFrom', () => {
  it('finds the row of the card the page was left from, and none for a page just opened', () => {
    const entries = Array.from({ length: 9 }, (_, index) => ({ ...GONE_GIRL, tmdbId: `${index}` }))
    const rows = posterRowsOf({ tabs: filmTabsOf(entries), department: acting, list: undefined })
    expect(rowLeftFrom({ rows, leftFrom: rows[1]?.cards[0]?.key ?? null })).toBe(1)
    expect(rowLeftFrom({ rows, leftFrom: null })).toBe(-1)
  })
})
