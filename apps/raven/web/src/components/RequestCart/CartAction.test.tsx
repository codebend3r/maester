import { afterEach, beforeEach, describe, expect, it, spyOn } from 'bun:test'
import { ITEM_TYPES, type RequestCart, UPCOMING_KINDS, type UpcomingTitle } from '@raven/core'
import { cleanup, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { CartAction } from '@/components/RequestCart/CartAction'
import { api } from '@/lib/api'
import { renderWithProviders } from '@/test/render'

const DUNE: UpcomingTitle = {
  type: ITEM_TYPES.movie,
  tmdbId: '438631',
  title: 'Dune',
  kind: UPCOMING_KINDS.documentary,
  released: '2021-09-15',
  poster: '/dune.jpg',
  ratings: [],
}

const KEPT = {
  type: ITEM_TYPES.movie,
  tmdbId: '438631',
  title: 'Dune',
  kind: UPCOMING_KINDS.documentary,
  released: '2021-09-15',
  poster: '/dune.jpg',
} as const

const EMPTY: RequestCart = {
  titles: [],
  budget: { limit: 10, left: 10, nextAt: null, isUnlimited: false },
}

describe('CartAction', () => {
  const getCart = spyOn(api, 'getRequestCart')
  const add = spyOn(api, 'addToRequestCart')
  const remove = spyOn(api, 'removeFromRequestCart')
  const server = { cart: EMPTY }

  beforeEach(() => {
    server.cart = EMPTY
    getCart.mockImplementation(async () => server.cart)
    add.mockImplementation(async (title) => {
      server.cart = { ...EMPTY, titles: [title] }
      return server.cart
    })
    remove.mockImplementation(async () => {
      server.cart = EMPTY
      return server.cart
    })
  })

  afterEach(() => {
    cleanup()
    ;[getCart, add, remove].forEach((spy) => spy.mockReset())
  })

  it('puts the title in the cart, then offers to take it out again', async () => {
    renderWithProviders({ ui: <CartAction title={DUNE} /> })
    await userEvent.click(await screen.findByRole('button', { name: 'Add to cart: Dune' }))
    expect(add).toHaveBeenCalledWith(KEPT)
    await userEvent.click(await screen.findByRole('button', { name: 'In cart: take Dune out' }))
    expect(remove).toHaveBeenCalledWith({ type: ITEM_TYPES.movie, tmdbId: '438631' })
    expect(await screen.findByRole('button', { name: 'Add to cart: Dune' })).toBeEnabled()
  })

  it('names a title the server gave no kind by its type', async () => {
    const { kind: _kind, ...unnamed } = DUNE
    renderWithProviders({ ui: <CartAction title={unnamed} /> })
    await userEvent.click(await screen.findByRole('button', { name: 'Add to cart: Dune' }))
    expect(add).toHaveBeenCalledWith({ ...KEPT, kind: UPCOMING_KINDS.movie })
  })

  it('offers nothing from a server that keeps no cart', async () => {
    getCart.mockImplementation(async () => {
      throw new Error('No such route')
    })
    renderWithProviders({ ui: <CartAction title={DUNE} /> })
    await waitFor(() => expect(getCart).toHaveBeenCalled())
    expect(screen.queryByRole('button')).toBeNull()
  })
})
