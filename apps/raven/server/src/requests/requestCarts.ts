import { Inject, Injectable } from '@nestjs/common'
import {
  type CartTitle,
  CHECKOUT_OUTCOMES,
  type CheckoutOutcome,
  type CheckoutOutcomeKind,
  REQUEST_CART_MOST,
  type RequestCart,
  type RequestCartOrder,
  type RequestCheckout,
  type TitleRequestAsk,
  askOf,
  cartLineOf,
  isInCart,
  isMatchItemType,
  isUpcomingKind,
  requestKeyOf,
} from '@raven/core'
import { CLOCK, type Clock } from '@/clock'
import { DatabaseService } from '@/db/database'
import type { Viewer } from '@/lock/lockService'
import type { AccountKey, ByAccount } from '@/media/viewingAccountKeys'
import { ArrError } from '@/requests/arrClient'
import {
  type Caller,
  DownloadRequests,
  REFUSAL_REASONS,
  RequestRefusal,
} from '@/requests/downloadRequests'
import { LIBRARY_HOLDINGS, LibraryTitles } from '@/upcoming/libraryTitles'

// Why the cart refuses a change: full, a title it can not take, or an order that is not the cart's.
export const CART_REFUSAL_REASONS = {
  full: 'full',
  held: 'held',
  requested: 'requested',
  order: 'order',
} as const

type CartRefusalReason = (typeof CART_REFUSAL_REASONS)[keyof typeof CART_REFUSAL_REASONS]

type CartRefusalProps = { reason: CartRefusalReason; message: string }

// A change to a request cart its rules refuse, and which rule.
export class CartRefusal extends Error {
  readonly reason: CartRefusalReason

  constructor({ reason, message }: CartRefusalProps) {
    super(message)
    this.name = 'CartRefusal'
    this.reason = reason
  }
}

type AddProps = Caller & { title: CartTitle; viewer: Pick<Viewer, 'seenItems'> }

type RemoveProps = Caller & { ask: TitleRequestAsk }

type OrderProps = Caller & { order: RequestCartOrder }

type ForgetProps = { account: AccountKey; ask: TitleRequestAsk }

type RequestOneProps = { caller: Caller; title: CartTitle }

type CartRow = {
  type: string
  tmdb_id: string
  title: string
  kind: string
  released: string | null
  poster: string | null
}

type TitleParams = ByAccount & { type: string; tmdbId: string }

type AddParams = TitleParams & {
  title: string
  kind: string
  released: string | null
  poster: string | null
  at: string
}

type PositionParams = TitleParams & { position: number }

const cartTitleOf = (row: CartRow): CartTitle | null =>
  isMatchItemType(row.type) && isUpcomingKind(row.kind)
    ? {
        type: row.type,
        tmdbId: row.tmdb_id,
        title: row.title,
        kind: row.kind,
        released: row.released,
        poster: row.poster,
      }
    : null

type ReportedFailure = RequestRefusal | ArrError

// A request's failure, where it is one a checkout reports and carries on past; any other is thrown on.
const reportedOf = (error: unknown): ReportedFailure => {
  if (error instanceof RequestRefusal || error instanceof ArrError) return error
  throw error
}

// What became of a title, by what its request failed with: null for one that went through.
const outcomeOf = (failure: ReportedFailure | null): CheckoutOutcomeKind => {
  if (failure === null) return CHECKOUT_OUTCOMES.requested
  return failure instanceof RequestRefusal && failure.reason !== REFUSAL_REASONS.spent
    ? CHECKOUT_OUTCOMES.taken
    : CHECKOUT_OUTCOMES.failed
}

/**
 * Each account's request cart: up to `REQUEST_CART_MOST` titles it means to
 * request, in the order it wants them requested. A checkout requests them
 * from the top, as many as the account's budget has left (every one for
 * whoever manages Raven), and those below the budget's line stay, moved up
 * to the top for the next day.
 */
@Injectable()
export class RequestCarts {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(DownloadRequests)
    private readonly requests: Pick<DownloadRequests, 'budget' | 'isRequested' | 'request'>,
    @Inject(LibraryTitles) private readonly library: Pick<LibraryTitles, 'holdingOf'>,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  private get db() {
    return this.database.db
  }

  private titles(account: AccountKey): CartTitle[] {
    return this.db
      .prepare<ByAccount, CartRow>(
        `SELECT type, tmdb_id, title, kind, released, poster FROM request_carts
          WHERE account_id = @account ORDER BY position`,
      )
      .all({ account })
      .map(cartTitleOf)
      .filter((title): title is CartTitle => title !== null)
  }

  // The caller's cart in request order, and their budget.
  cart(caller: Caller): RequestCart {
    return { titles: this.titles(caller.account), budget: this.requests.budget(caller) }
  }

  /**
   * Puts a title at the foot of the cart; one in it already stays where it
   * is. Refused for a title a library the viewer sees holds or someone
   * requested, and once the cart holds `REQUEST_CART_MOST`. One only a library
   * locked to them holds is taken as one nobody does, so the lock keeps its secret.
   */
  add({ title, viewer, ...caller }: AddProps): RequestCart {
    if (this.library.holdingOf({ ask: title, viewer }).kind === LIBRARY_HOLDINGS.seen) {
      throw new CartRefusal({
        reason: CART_REFUSAL_REASONS.held,
        message: 'A library holds this title already',
      })
    }
    if (this.requests.isRequested(title)) {
      throw new CartRefusal({
        reason: CART_REFUSAL_REASONS.requested,
        message: 'Someone has requested this already',
      })
    }
    const titles = this.titles(caller.account)
    if (isInCart({ titles, ask: title })) return this.cart(caller)
    if (titles.length >= REQUEST_CART_MOST) {
      throw new CartRefusal({
        reason: CART_REFUSAL_REASONS.full,
        message: `A request cart holds at most ${REQUEST_CART_MOST} titles`,
      })
    }
    this.db
      .prepare<AddParams>(
        `INSERT INTO request_carts
           (account_id, type, tmdb_id, title, kind, released, poster, position, added_at)
         SELECT @account, @type, @tmdbId, @title, @kind, @released, @poster,
                COALESCE(MAX(position), -1) + 1, @at
           FROM request_carts WHERE account_id = @account`,
      )
      .run({
        account: caller.account,
        type: title.type,
        tmdbId: title.tmdbId,
        title: title.title,
        kind: title.kind,
        released: title.released,
        poster: title.poster,
        at: new Date(this.clock.now()).toISOString(),
      })
    return this.cart(caller)
  }

  // Takes a title out of the cart; one not in it changes nothing.
  remove({ ask, ...caller }: RemoveProps): RequestCart {
    this.forget({ account: caller.account, ask })
    return this.cart(caller)
  }

  private forget({ account, ask }: ForgetProps): void {
    this.db
      .prepare<TitleParams>(
        'DELETE FROM request_carts WHERE account_id = @account AND type = @type AND tmdb_id = @tmdbId',
      )
      .run({ account, type: ask.type, tmdbId: ask.tmdbId })
  }

  // Puts the cart in `order`, which must name every title in it once, and nothing else.
  order({ order, ...caller }: OrderProps): RequestCart {
    const { account } = caller
    this.db.transaction(() => {
      const kept = new Set(this.titles(account).map(requestKeyOf))
      const asked = order.titles.map(requestKeyOf)
      const isSameCart =
        asked.length === kept.size &&
        new Set(asked).size === asked.length &&
        asked.every((key) => kept.has(key))
      if (!isSameCart) {
        throw new CartRefusal({
          reason: CART_REFUSAL_REASONS.order,
          message: 'Send every title of the cart once, in its new order',
        })
      }
      const place = this.db.prepare<PositionParams>(
        `UPDATE request_carts SET position = @position
          WHERE account_id = @account AND type = @type AND tmdb_id = @tmdbId`,
      )
      order.titles.forEach(({ type, tmdbId }, position) =>
        place.run({ account, type, tmdbId, position }),
      )
    })()
    return this.cart(caller)
  }

  /**
   * Requests the cart's titles from the top, one at a time, as many as the
   * budget has left. A title requested, or one someone else has, leaves the
   * cart; one its arr fails stays where it was. Every title the budget did not
   * reach stays, now at the top. A failure that is neither the rules' nor an
   * arr's is thrown, after what was done before it is kept.
   */
  async checkout(caller: Caller): Promise<RequestCheckout> {
    const titles = this.titles(caller.account)
    const line = cartLineOf({ count: titles.length, budget: this.requests.budget(caller) })
    const outcomes = await titles
      .slice(0, line)
      .reduce<Promise<CheckoutOutcome[]>>(
        async (done, title) => [...(await done), await this.requestOne({ caller, title })],
        Promise.resolve([]),
      )
    return { outcomes, cart: this.cart(caller) }
  }

  private async requestOne({ caller, title }: RequestOneProps): Promise<CheckoutOutcome> {
    const ask = askOf(title)
    const failure = await this.requests.request({ ...caller, ask }).then(() => null, reportedOf)
    const outcome = outcomeOf(failure)
    if (outcome !== CHECKOUT_OUTCOMES.failed) this.forget({ account: caller.account, ask })
    return { ...ask, title: title.title, outcome, message: failure?.message ?? null }
  }
}
