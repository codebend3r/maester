import { afterEach, beforeEach, describe, expect, it, spyOn } from 'bun:test'
import {
  type CartTitle,
  CHECKOUT_OUTCOMES,
  ITEM_TYPES,
  type RequestCart,
  UPCOMING_KINDS,
} from '@raven/core'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { api } from '@/lib/api'
import { RequestsCheckoutPage } from '@/pages/RequestsCheckoutPage/RequestsCheckoutPage'
import { renderWithProviders } from '@/test/render'

type MovieProps = Pick<CartTitle, 'tmdbId' | 'title'>

const movie = ({ tmdbId, title }: MovieProps): CartTitle => ({
  type: ITEM_TYPES.movie,
  tmdbId,
  title,
  kind: UPCOMING_KINDS.movie,
  released: '2020-01-01',
  poster: null,
})

const ALIEN = movie({ tmdbId: '1', title: 'Alien' })
const BRAZIL = movie({ tmdbId: '2', title: 'Brazil' })
const CASINO = movie({ tmdbId: '3', title: 'Casino' })

const BUDGET = { limit: 10, left: 2, nextAt: null, isUnlimited: false }

// The rows' text in list order, the budget's line among them.
const rowsText = () => screen.getAllByRole('listitem').map((row) => row.textContent ?? '')

describe('RequestsCheckoutPage', () => {
  const getCart = spyOn(api, 'getRequestCart')
  const order = spyOn(api, 'orderRequestCart')
  const checkout = spyOn(api, 'checkOutRequestCart')
  const server: { cart: RequestCart } = { cart: { titles: [], budget: BUDGET } }

  beforeEach(() => {
    server.cart = { titles: [ALIEN, BRAZIL, CASINO], budget: BUDGET }
    getCart.mockImplementation(async () => server.cart)
    order.mockImplementation(async ({ titles }) => {
      server.cart = {
        ...server.cart,
        titles: titles.flatMap(
          (ask) => server.cart.titles.find((title) => title.tmdbId === ask.tmdbId) ?? [],
        ),
      }
      return server.cart
    })
    checkout.mockImplementation(async () => {
      server.cart = { titles: [CASINO], budget: { ...BUDGET, left: 0 } }
      return {
        outcomes: [
          { ...ALIEN, outcome: CHECKOUT_OUTCOMES.requested, message: null },
          {
            ...BRAZIL,
            outcome: CHECKOUT_OUTCOMES.taken,
            message: 'Someone has requested this already',
          },
        ],
        cart: server.cart,
      }
    })
  })

  afterEach(() => {
    cleanup()
    getCart.mockReset()
    order.mockReset()
    checkout.mockReset()
  })

  it('shows the budget and draws its line after as many titles as it allows', async () => {
    renderWithProviders({ ui: <RequestsCheckoutPage /> })
    await screen.findByText('Alien')
    expect(screen.getByText('2 of 10 requests left today')).toBeInTheDocument()
    const rows = rowsText()
    expect(rows).toHaveLength(4)
    expect(rows[0]).toContain('Alien')
    expect(rows[1]).toContain('Brazil')
    expect(rows[2]).toContain('Your budget ends here: 2 requests today')
    expect(rows[2]).toContain('1 title waits for another day')
    expect(rows[3]).toContain('Casino')
    expect(screen.getByRole('button', { name: /Request all/ })).toHaveTextContent(
      'Request 2 titles',
    )
  })

  it('moves a title with its buttons and with the arrow keys on its handle', async () => {
    renderWithProviders({ ui: <RequestsCheckoutPage /> })
    await userEvent.click(await screen.findByRole('button', { name: 'Move Casino up' }))
    expect(order).toHaveBeenLastCalledWith({
      titles: [ALIEN, CASINO, BRAZIL].map(({ type, tmdbId }) => ({ type, tmdbId })),
    })
    await waitFor(() => expect(rowsText()[1]).toContain('Casino'))
    screen.getByRole('button', { name: 'Drag Alien to a new place' }).focus()
    await userEvent.keyboard('{ArrowDown}')
    expect(order).toHaveBeenLastCalledWith({
      titles: [CASINO, ALIEN, BRAZIL].map(({ type, tmdbId }) => ({ type, tmdbId })),
    })
    expect(await screen.findByText('Alien moved to 2 of 3')).toBeInTheDocument()
  })

  it('keeps the newest order while the answer to an earlier move comes back', async () => {
    const answers = [Promise.withResolvers<RequestCart>(), Promise.withResolvers<RequestCart>()]
    const replies = answers.map(({ promise }) => promise)
    order.mockImplementation(() => replies.shift() ?? Promise.reject(new Error('Asked too often')))
    renderWithProviders({ ui: <RequestsCheckoutPage /> })
    const up = await screen.findByRole('button', { name: 'Move Casino up' })
    await userEvent.click(up)
    await userEvent.click(up)
    await waitFor(() => expect(rowsText()[0]).toContain('Casino'))
    // The second move waits for the first's answer, which must not put Casino back in the middle.
    expect(order).toHaveBeenCalledTimes(1)
    answers[0]?.resolve({ titles: [ALIEN, CASINO, BRAZIL], budget: BUDGET })
    await waitFor(() => expect(order).toHaveBeenCalledTimes(2))
    expect(rowsText()[0]).toContain('Casino')
    answers[1]?.resolve({ titles: [CASINO, ALIEN, BRAZIL], budget: BUDGET })
    await waitFor(() => expect(rowsText()[0]).toContain('Casino'))
  })

  it('requests what is above the line and says what became of each', async () => {
    renderWithProviders({ ui: <RequestsCheckoutPage /> })
    await userEvent.click(await screen.findByRole('button', { name: /Request all/ }))
    const results = await screen.findByRole('region', { name: 'What was requested' })
    expect(within(results).getByText('Requested')).toBeInTheDocument()
    expect(within(results).getByText('Already requested')).toBeInTheDocument()
    await waitFor(() => expect(screen.getByText('0 of 10 requests left today')).toBeInTheDocument())
    expect(screen.getByRole('button', { name: /Request all/ })).toBeDisabled()
  })

  it('draws no line for whoever no budget holds', async () => {
    server.cart = { ...server.cart, budget: { ...BUDGET, isUnlimited: true } }
    renderWithProviders({ ui: <RequestsCheckoutPage /> })
    await screen.findByText('Alien')
    expect(screen.getByText('No request budget: everything here is requested.')).toBeInTheDocument()
    expect(screen.queryByText(/Your budget ends here/)).toBeNull()
    expect(screen.getByRole('button', { name: /Request all/ })).toHaveTextContent(
      'Request 3 titles',
    )
  })

  it('says so when the cart is empty', async () => {
    server.cart = { ...server.cart, titles: [] }
    renderWithProviders({ ui: <RequestsCheckoutPage /> })
    expect(await screen.findByText(/Your request cart is empty/)).toBeInTheDocument()
  })
})
