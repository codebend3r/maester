import { describe, expect, it } from 'bun:test'
import {
  AUTH_HEADERS,
  FILMOGRAPHY_DEPARTMENTS,
  ITEM_IMAGE_KINDS,
  ITEM_TYPES,
  PERSON_COPY,
  REQUEST_STATUSES,
  TIMELINE_LANES,
  type TitleRequests,
  filmTabsOf,
} from '@raven/core'

import { CARD_CHECKS } from '@/queries/cards'
import { careerOf, careerTabsOf, filmographyTarget } from '@/queries/career'
import { ROUTE_TARGETS, itemTarget } from '@/routes'
import { BUSBOYS, itemApi } from '@/test/itemServer'
import { BUSBOYS_ENTRY, LATE_SHOW, NIGHT_SHIFT } from '@/test/personServer'

const COOKIE = { [AUTH_HEADERS.cookie]: 'raven_unlock=u.1' }
const pictures = { api: itemApi(), headersFor: () => COOKIE }

const NIGHT_SHIFT_REQUESTED: TitleRequests = {
  budget: { limit: 5, left: 3, nextAt: null, isUnlimited: false },
  kinds: { movie: true, show: true },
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

describe('filmographyTarget', () => {
  it('opens a title Raven holds on its own page, and one it does not on its Requests page', () => {
    expect(filmographyTarget(BUSBOYS_ENTRY)).toEqual(itemTarget(BUSBOYS.id))
    expect(filmographyTarget(NIGHT_SHIFT)).toEqual({
      kind: ROUTE_TARGETS.upcoming,
      title: { type: ITEM_TYPES.movie, tmdbId: NIGHT_SHIFT.tmdbId },
    })
  })
})

describe('careerTabsOf', () => {
  const tabs = careerTabsOf({
    tabs: filmTabsOf([NIGHT_SHIFT, BUSBOYS_ENTRY, LATE_SHOW]),
    list: NIGHT_SHIFT_REQUESTED,
    ...pictures,
  })

  it("runs the titles by kind of work in the web's tab order, each kept in the server's order", () => {
    expect(tabs.map(({ key, title }) => ({ key, title }))).toEqual([
      { key: FILMOGRAPHY_DEPARTMENTS.acting, title: PERSON_COPY.departments.acting },
      { key: FILMOGRAPHY_DEPARTMENTS.directing, title: PERSON_COPY.departments.directing },
    ])
    expect(tabs[0]?.cards.map(({ title }) => title)).toEqual([
      NIGHT_SHIFT.title,
      BUSBOYS_ENTRY.title,
    ])
    expect(tabs[1]?.cards.map(({ title }) => title)).toEqual([BUSBOYS_ENTRY.title])
  })

  it('says each title’s year, or TBA, and their parts in it under that kind of work', () => {
    expect(tabs[0]?.cards.map(({ line }) => line)).toEqual([
      `${PERSON_COPY.undated} · Cook`,
      '2026 · Rudy',
    ])
    expect(tabs[1]?.cards[0]?.line).toBe('2026 · Director')
  })

  it("wears Raven's poster where it holds the title, else TMDB's through the server", () => {
    const [nightShift, busboys] = tabs[0]?.cards ?? []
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

  it('checks a title Raven does not hold once it is requested, and opens it where it is', () => {
    const [nightShift, busboys] = tabs[0]?.cards ?? []
    expect(nightShift?.check).toBe(CARD_CHECKS.requested)
    expect(nightShift?.target).toEqual(filmographyTarget(NIGHT_SHIFT))
    expect(busboys?.check).toBeNull()
    expect(busboys?.target).toEqual(itemTarget(BUSBOYS.id))
  })

  it('keeps the same title apart in each kind of work it sits in', () => {
    const keys = tabs.flatMap(({ cards }) => cards.map(({ key }) => key))
    expect(new Set(keys).size).toBe(keys.length)
  })

  it('leaves the requested check off while nothing is requested', () => {
    const [unasked] = careerTabsOf({
      tabs: filmTabsOf([NIGHT_SHIFT]),
      list: undefined,
      ...pictures,
    })
    expect(unasked?.cards[0]?.check).toBeNull()
  })
})

describe('careerOf', () => {
  const entries = [NIGHT_SHIFT, BUSBOYS_ENTRY, LATE_SHOW]

  const careerFor = (asked: Parameters<typeof careerOf>[0]['asked']) =>
    careerOf({ entries, list: NIGHT_SHIFT_REQUESTED, asked, ...pictures })

  it('lists each title once by decade, newest first, with what they did on it', () => {
    const decades = careerFor(null)?.decades ?? []
    expect(decades.map(({ name, titles }) => ({ name, films: titles.length }))).toEqual([
      { name: PERSON_COPY.undated, films: 1 },
      { name: '2020s', films: 1 },
    ])
    expect(decades[1]?.titles[0]).toMatchObject({
      lane: TIMELINE_LANES.behind,
      note: 'as Rudy',
      card: { line: '2026 · Directed · as Rudy', target: itemTarget(BUSBOYS.id) },
    })
    expect(decades[0]?.titles[0]?.card.check).toBe(CARD_CHECKS.requested)
  })

  it('runs the line from the oldest, what has no date yet last', () => {
    const career = careerFor(null)
    expect(career?.line.map(({ card }) => card.title)).toEqual([
      BUSBOYS_ENTRY.title,
      NIGHT_SHIFT.title,
    ])
    expect(career?.legend).toBe('Above the line: Directed. Below it: Acted in.')
  })

  it('opens the films on the work their name was pressed for, else on what they have most of', () => {
    expect(careerFor(FILMOGRAPHY_DEPARTMENTS.directing)?.opensOn).toBe(
      FILMOGRAPHY_DEPARTMENTS.directing,
    )
    expect(careerFor(null)?.opensOn).toBe(FILMOGRAPHY_DEPARTMENTS.acting)
    expect(careerFor(FILMOGRAPHY_DEPARTMENTS.writing)?.opensOn).toBe(FILMOGRAPHY_DEPARTMENTS.acting)
  })

  it('is nothing for someone TMDB lists no titles for', () => {
    expect(careerOf({ entries: [], list: undefined, asked: null, ...pictures })).toBeNull()
  })
})
