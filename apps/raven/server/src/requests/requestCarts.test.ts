import {
  type CartTitle,
  CHECKOUT_OUTCOMES,
  ITEM_TYPES,
  REQUEST_CART_MOST,
  type RequestBudget,
  REQUEST_STATUSES,
  type TitleRequestAsk,
  UPCOMING_KINDS,
  requestKeyOf,
} from '@raven/core'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { ARR_ERROR_KINDS, ArrError } from '@/requests/arrClient'
import { REFUSAL_REASONS, RequestRefusal } from '@/requests/downloadRequests'
import { CartRefusal, RequestCarts } from '@/requests/requestCarts'
import { manualClock } from '@/test/clock'
import { testDatabase } from '@/test/database'
import { TEST_ACCOUNTS } from '@/test/repositories'
import { LibraryTitles } from '@/upcoming/libraryTitles'

const movie = (tmdbId: string): CartTitle => ({
  type: ITEM_TYPES.movie,
  tmdbId,
  title: `Movie ${tmdbId}`,
  kind: UPCOMING_KINDS.movie,
  released: '2001-01-01',
  poster: `/${tmdbId}.jpg`,
})

// A viewer nothing is locked to, and one everything is.
const SEES_ALL = { seenItems: (itemIds: readonly number[]) => new Set(itemIds) }
const SEES_NOTHING = { seenItems: () => new Set<number>() }

const idsOf = (titles: readonly TitleRequestAsk[]): string[] => titles.map(({ tmdbId }) => tmdbId)

// What the fake downloader does with each title it is asked for, by TMDB id; requested when unnamed.
type Answers = Record<string, Error>

type FakeState = {
  left: number
  isUnlimited: boolean
  answers: Answers
  asked: string[]
  requested: string[]
}

describe('request carts', () => {
  const database = testDatabase('raven-request-carts-')
  const time = manualClock()
  const state: FakeState = { left: 2, isUnlimited: false, answers: {}, asked: [], requested: [] }
  const budget = (): RequestBudget => ({
    limit: 10,
    left: state.left,
    nextAt: null,
    isUnlimited: state.isUnlimited,
  })
  const carts = () =>
    new RequestCarts(
      database.get(),
      {
        budget,
        isRequested: ({ tmdbId }) => state.requested.includes(tmdbId),
        request: async ({ ask }) => {
          state.asked = [...state.asked, ask.tmdbId]
          const answer = state.answers[ask.tmdbId]
          if (answer !== undefined) throw answer
          state.left -= 1
          return {
            ...ask,
            title: '',
            status: REQUEST_STATUSES.searching,
            requestedAt: '',
            isMine: true,
            isHeld: false,
            libraryItemId: null,
          }
        },
      },
      new LibraryTitles(database.get()),
      time.clock,
    )
  const caller = { account: TEST_ACCOUNTS.a, isUnlimited: false }
  const adder = { ...caller, viewer: SEES_ALL }

  beforeAll(() => database.open())
  afterAll(() => database.close())
  beforeEach(() => {
    database.get().db.exec('DELETE FROM request_carts')
    Object.assign(state, { left: 2, isUnlimited: false, answers: {}, asked: [], requested: [] })
  })

  it('keeps titles in the order they were added, each once', () => {
    carts().add({ ...adder, title: movie('1') })
    carts().add({ ...adder, title: movie('2') })
    const cart = carts().add({ ...adder, title: movie('1') })
    expect(idsOf(cart.titles)).toEqual(['1', '2'])
    expect(cart.titles[0]).toEqual(movie('1'))
  })

  it("keeps each account's cart to itself", () => {
    carts().add({ ...adder, title: movie('1') })
    expect(carts().cart({ account: TEST_ACCOUNTS.b, isUnlimited: false }).titles).toEqual([])
  })

  it('refuses a title a library holds, unless only one locked to the viewer does', () => {
    database
      .get()
      .db.prepare(
        `INSERT INTO items (type, tmdb_id, title, sort_title, fetched_at)
         VALUES ('movie', '8', 'Eight', 'Eight', '2001-01-01')`,
      )
      .run()
    expect(() => carts().add({ ...adder, title: movie('8') })).toThrow(CartRefusal)
    const cart = carts().add({ ...caller, viewer: SEES_NOTHING, title: movie('8') })
    expect(idsOf(cart.titles)).toEqual(['8'])
  })

  it('refuses a title someone requested already', () => {
    state.requested = ['7']
    expect(() => carts().add({ ...adder, title: movie('7') })).toThrow(CartRefusal)
  })

  it(`refuses a title past ${REQUEST_CART_MOST}`, () => {
    const insert = database.get().db.prepare(
      `INSERT INTO request_carts (account_id, type, tmdb_id, title, kind, position, added_at)
         VALUES (?, 'movie', ?, 'A movie', 'movie', ?, '2001-01-01')`,
    )
    Array.from({ length: REQUEST_CART_MOST }, (_, at) => insert.run(caller.account, `${at}`, at))
    expect(() => carts().add({ ...adder, title: movie('5000') })).toThrow(CartRefusal)
  })

  it('takes a title out', () => {
    carts().add({ ...adder, title: movie('1') })
    carts().add({ ...adder, title: movie('2') })
    expect(idsOf(carts().remove({ ...caller, ask: movie('1') }).titles)).toEqual(['2'])
  })

  it('puts the cart in a new order, and refuses one that is not the whole cart', () => {
    ;['1', '2', '3'].forEach((id) => carts().add({ ...adder, title: movie(id) }))
    const order = { titles: [movie('3'), movie('1'), movie('2')] }
    expect(idsOf(carts().order({ ...caller, order }).titles)).toEqual(['3', '1', '2'])
    expect(() => carts().order({ ...caller, order: { titles: [movie('3')] } })).toThrow(CartRefusal)
    expect(() =>
      carts().order({ ...caller, order: { titles: [movie('3'), movie('3'), movie('1')] } }),
    ).toThrow(CartRefusal)
  })

  it('requests the titles above the line and moves the rest up', async () => {
    ;['1', '2', '3', '4'].forEach((id) => carts().add({ ...adder, title: movie(id) }))
    const done = await carts().checkout(caller)
    expect(state.asked).toEqual(['1', '2'])
    expect(done.outcomes.map(({ outcome }) => outcome)).toEqual([
      CHECKOUT_OUTCOMES.requested,
      CHECKOUT_OUTCOMES.requested,
    ])
    expect(idsOf(done.cart.titles)).toEqual(['3', '4'])
  })

  it('requests every title for whoever no budget holds', async () => {
    state.isUnlimited = true
    state.left = 0
    ;['1', '2', '3'].forEach((id) => carts().add({ ...adder, title: movie(id) }))
    const done = await carts().checkout({ ...caller, isUnlimited: true })
    expect(state.asked).toEqual(['1', '2', '3'])
    expect(done.cart.titles).toEqual([])
  })

  it('throws a failure that is neither the rules nor the downloader, keeping what went before it', async () => {
    state.answers = { '2': new Error('disk') }
    ;['1', '2'].forEach((id) => carts().add({ ...adder, title: movie(id) }))
    await expect(carts().checkout(caller)).rejects.toThrow('disk')
    expect(idsOf(carts().cart(caller).titles)).toEqual(['2'])
  })

  it('drops a title someone has, and keeps one its downloader failed', async () => {
    state.answers = {
      '1': new RequestRefusal({ reason: REFUSAL_REASONS.taken, message: 'taken' }),
      '2': new ArrError({ kind: ARR_ERROR_KINDS.failed, message: 'down' }),
    }
    ;['1', '2', '3'].forEach((id) => carts().add({ ...adder, title: movie(id) }))
    const done = await carts().checkout(caller)
    expect(done.outcomes.map(({ outcome, message }) => ({ outcome, message }))).toEqual([
      { outcome: CHECKOUT_OUTCOMES.taken, message: 'taken' },
      { outcome: CHECKOUT_OUTCOMES.failed, message: 'down' },
    ])
    expect(done.cart.titles.map(requestKeyOf)).toEqual([
      requestKeyOf(movie('2')),
      requestKeyOf(movie('3')),
    ])
  })
})
