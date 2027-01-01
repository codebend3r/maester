import { CHECKOUT_OUTCOMES, type CheckoutOutcomeKind } from '@raven/core'

type CountProps = { count: number }

type BudgetLineProps = { left: number; limit: number }

type OverProps = { over: number }

type LineProps = { left: number }

type MovedProps = { title: string; at: number; count: number }

// Every word the request cart says: on a title's card, in the corner and on its own page.
export const REQUEST_CART_COPY = {
  add: 'Add to cart',
  addFor: (title: string) => `Add to cart: ${title}`,
  inCart: 'In cart',
  removeFor: (title: string) => `In cart: take ${title} out`,
  full: (most: number) => `Your request cart is full: it holds at most ${most} titles.`,
  cart: 'Request cart',
  cartWith: ({ count }: CountProps) =>
    count === 1 ? 'Request cart, 1 title' : `Request cart, ${count} titles`,
  pageTitle: 'Requests checkout',
  intro:
    'Drag the titles into the order you want them. Everything above the line is requested; what is below it moves to the top for your next requests.',
  empty:
    'Your request cart is empty. Add titles from Requests, or search for one Raven does not have yet.',
  loading: 'Reading your request cart',
  budget: ({ left, limit }: BudgetLineProps) => `${left} of ${limit} requests left today`,
  unlimited: 'No request budget: everything here is requested.',
  nextAt: (at: string) => `More come back ${at}.`,
  line: ({ left }: LineProps) =>
    left === 1
      ? 'Your budget ends here: 1 request today'
      : `Your budget ends here: ${left} requests today`,
  overLine: ({ over }: OverProps) =>
    over === 1 ? '1 title waits for another day' : `${over} titles wait for another day`,
  requestAll: 'Request all',
  requestAllCount: ({ count }: CountProps) =>
    count === 1 ? 'Request 1 title' : `Request ${count} titles`,
  requesting: 'Requesting',
  nothingToRequest: 'No requests are left today.',
  remove: 'Remove',
  moveUpFor: (title: string) => `Move ${title} up`,
  moveDownFor: (title: string) => `Move ${title} down`,
  dragFor: (title: string) => `Drag ${title} to a new place`,
  movedTo: ({ title, at, count }: MovedProps) => `${title} moved to ${at} of ${count}`,
  results: 'What was requested',
  failed: 'The request did not go through.',
  outcomes: {
    [CHECKOUT_OUTCOMES.requested]: 'Requested',
    [CHECKOUT_OUTCOMES.taken]: 'Already requested',
    [CHECKOUT_OUTCOMES.failed]: 'Kept in the cart',
  } as const satisfies Record<CheckoutOutcomeKind, string>,
} as const
