import { ITEM_TYPES } from '@raven/core'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { FAVOURITE_OUTCOMES } from '@/media/favouriteOutcomes'
import { UserRatings } from '@/media/userRatings'
import { localSeason } from '@/metadata/localItems'
import { testDatabase } from '@/test/database'
import { TEST_ACCOUNTS, repositories } from '@/test/repositories'

describe('user ratings', () => {
  const database = testDatabase('raven-user-ratings-')
  const state = { show: 0 }
  const ratings = () => new UserRatings(database.get(), repositories(database.get()).metadata)

  beforeAll(async () => {
    await database.open()
    state.show = repositories(database.get()).metadata.save({
      item: {
        ...localSeason({ showTmdbId: '700', number: 1 }),
        type: ITEM_TYPES.show,
        tmdbId: '700',
        number: null,
        title: 'Andor',
      },
    })
  })
  afterAll(() => database.close())

  it('keeps one mark a title for each account, the last one given', () => {
    const { a, b } = TEST_ACCOUNTS
    expect(ratings().ratingOf({ itemId: state.show, account: a })).toBeNull()
    expect(ratings().set({ itemId: state.show, rating: 80, account: a })).toBe(
      FAVOURITE_OUTCOMES.done,
    )
    expect(ratings().set({ itemId: state.show, rating: 0, account: b })).toBe(
      FAVOURITE_OUTCOMES.done,
    )
    expect(ratings().set({ itemId: state.show, rating: 100, account: a })).toBe(
      FAVOURITE_OUTCOMES.done,
    )
    expect(ratings().ratingOf({ itemId: state.show, account: a })).toBe(100)
    expect(ratings().ratingOf({ itemId: state.show, account: b })).toBe(0)
  })

  it('takes a mark back, and refuses one for a title that is not there', () => {
    const account = TEST_ACCOUNTS.a
    expect(ratings().set({ itemId: state.show, rating: null, account })).toBe(
      FAVOURITE_OUTCOMES.done,
    )
    expect(ratings().ratingOf({ itemId: state.show, account })).toBeNull()
    expect(ratings().ratingOf({ itemId: state.show, account: TEST_ACCOUNTS.b })).toBe(0)
    expect(ratings().set({ itemId: 999_999, rating: 50, account })).toBe(FAVOURITE_OUTCOMES.missing)
    expect(ratings().set({ itemId: 999_999, rating: null, account })).toBe(FAVOURITE_OUTCOMES.done)
  })
})
