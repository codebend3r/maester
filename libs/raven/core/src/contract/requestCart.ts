import { isMatchItemType } from '@/contract/items'
import { isTmdbId } from '@/contract/metadata'
import { isRequestBudget, isTitleRequestAsk, type TitleRequestAsk } from '@/contract/requests'
import { isUpcomingKind } from '@/contract/upcoming'
import {
  type Infer,
  isNumber,
  isString,
  listOf,
  matching,
  nullable,
  object,
  oneOf,
  wholeNumberIn,
} from '@/schema'

// The parameters of the request cart's and the budgets' routes.
export const REQUEST_CART_PARAMS = { type: 'type', tmdbId: 'tmdbId', account: 'account' } as const

/**
 * Where an account keeps the titles it means to request, puts them in the
 * order it wants them requested, and requests as many as its budget allows;
 * and where the owner reads and sets each member's budget.
 */
export const REQUEST_CART_PATHS = {
  cart: '/api/request-cart',
  order: '/api/request-cart/order',
  checkout: '/api/request-cart/checkout',
  title: `/api/request-cart/:${REQUEST_CART_PARAMS.type}/:${REQUEST_CART_PARAMS.tmdbId}`,
  limits: '/api/request-limits',
  limit: `/api/request-limits/:${REQUEST_CART_PARAMS.account}`,
} as const

// How many titles one account's request cart holds at most.
export const REQUEST_CART_MOST = 1000

// The highest daily budget the owner may give a member.
export const REQUEST_LIMIT_MOST = 1000

// A title's name as a cart keeps it: some text, and not a whole page of it.
const isCartTitleName = matching(/^[\s\S]{1,500}$/u)

// TMDB's poster path, `/abc123.jpg`, served through `/api/images/poster`.
const isPosterPath = matching(/^\/[\w.-]{1,200}$/u)

/**
 * A movie or show no library holds, as Requests or a search shows it and
 * a request cart keeps it: enough to show it without asking TMDB again.
 */
export const isCartTitle = object({
  type: isMatchItemType,
  tmdbId: isTmdbId,
  title: isCartTitleName,
  // Whether it is a movie, a show, a documentary or anime.
  kind: isUpcomingKind,
  // `YYYY-MM-DD`: a movie's release, or a show's first episode; null while TMDB has no date.
  released: nullable(isString),
  poster: nullable(isPosterPath),
})

export type CartTitle = Infer<typeof isCartTitle>

/**
 * `GET` on `REQUEST_CART_PATHS.cart`, and what every change to the cart
 * answers: its titles in the order they will be requested, and the caller's
 * budget, which says how many of them the next checkout requests.
 */
export const isRequestCart = object({
  titles: listOf(isCartTitle),
  budget: isRequestBudget,
})

export type RequestCart = Infer<typeof isRequestCart>

// `PUT` on `REQUEST_CART_PATHS.order`: every title of the cart, once each, in its new order.
export const isRequestCartOrder = object({
  titles: listOf(isTitleRequestAsk),
})

export type RequestCartOrder = Infer<typeof isRequestCartOrder>

// What a checkout did with each title it reached.
export const CHECKOUT_OUTCOMES = {
  // Asked of its Sonarr or Radarr, and out of the cart.
  requested: 'requested',
  // Someone asked for it first, or its arr holds it already: out of the cart, nothing spent.
  taken: 'taken',
  // Its arr refused or could not be reached: it stays in the cart, nothing spent.
  failed: 'failed',
} as const

export type CheckoutOutcomeKind = (typeof CHECKOUT_OUTCOMES)[keyof typeof CHECKOUT_OUTCOMES]

const isCheckoutOutcome = object({
  type: isMatchItemType,
  tmdbId: isString,
  title: isString,
  outcome: oneOf(Object.values(CHECKOUT_OUTCOMES)),
  // Why it was taken or failed, as the server says it; null once requested.
  message: nullable(isString),
})

export type CheckoutOutcome = Infer<typeof isCheckoutOutcome>

/**
 * `POST` on `REQUEST_CART_PATHS.checkout`: what became of each title above
 * the budget's line, in cart order, and the cart after it, whose titles
 * below the line have moved up to the top.
 */
export const isRequestCheckout = object({
  outcomes: listOf(isCheckoutOutcome),
  cart: isRequestCart,
})

export type RequestCheckout = Infer<typeof isRequestCheckout>

// How many requests a day a member's budget allows.
const isRequestLimitValue = wholeNumberIn({ min: 0, max: REQUEST_LIMIT_MOST })

// A member whose budget the owner set apart from the default.
const isRequestLimit = object({
  accountId: isString,
  dailyLimit: isRequestLimitValue,
})

// `GET` on `REQUEST_CART_PATHS.limits`: the budget every member has, and those the owner set apart; the owner's alone.
export const isRequestLimits = object({
  defaultLimit: isNumber,
  limits: listOf(isRequestLimit),
})

export type RequestLimits = Infer<typeof isRequestLimits>

// `PUT` on `REQUEST_CART_PATHS.limit`: the member's own budget, or null to give them the default again.
export const isRequestLimitChange = object({
  dailyLimit: nullable(isRequestLimitValue),
})

export type RequestLimitChange = Infer<typeof isRequestLimitChange>

type IsInCartProps = { titles: readonly TitleRequestAsk[]; ask: TitleRequestAsk }

// Whether `ask` is in the cart's `titles`.
export const isInCart = ({ titles, ask }: IsInCartProps): boolean =>
  titles.some((title) => title.type === ask.type && title.tmdbId === ask.tmdbId)

type CartLineOfProps = { count: number; budget: RequestCart['budget'] }

/**
 * How many of a cart's `count` titles the next checkout requests: every one
 * for whoever no budget holds, else as many as the budget has left.
 */
export const cartLineOf = ({ count, budget }: CartLineOfProps): number =>
  budget.isUnlimited ? count : Math.min(count, budget.left)
