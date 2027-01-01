import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  Header,
  Inject,
  Param,
  Post,
  Put,
  Req,
} from '@nestjs/common'
import {
  REQUEST_CART_PARAMS,
  REQUEST_CART_PATHS,
  ROUTES,
  type CartTitle,
  type RequestCart,
  type RequestCartOrder,
  type RequestLimitChange,
  type RequestCheckout,
  type RequestLimits as RequestLimitsView,
  isAccountId,
} from '@raven/core'
import { CACHE_POLICIES, HEADERS } from '@shared/server'
import type { FastifyRequest } from 'fastify'
import { AdminOnly, ForViewers } from '@/admin/adminGuard'
import { Management } from '@/auth/management'
import { Public } from '@/lock/lockGuard'
import type { Viewer } from '@/lock/lockService'
import { RequestViewer } from '@/lock/requestViewerParam'
import type { AccountKey } from '@/media/viewingAccountKeys'
import { ViewingAccount } from '@/media/viewingAccountParam'
import type { Caller } from '@/requests/downloadRequests'
import { CART_REFUSAL_REASONS, CartRefusal, RequestCarts } from '@/requests/requestCarts'
import { RequestLimits } from '@/requests/requestLimits'
import { routeBody } from '@/routeBody'
import { titleAskOf } from '@/upcoming/titleAsk'

// A cart's refusal as the route answers it: a 400 for an order that is not the cart's, else a 409; anything else is thrown on.
const answerOf = (error: unknown): never => {
  if (error instanceof CartRefusal && error.reason === CART_REFUSAL_REASONS.order) {
    throw new BadRequestException(error.message)
  }
  if (error instanceof CartRefusal) throw new ConflictException(error.message)
  throw error
}

type CallerOfProps = { account: AccountKey; request: FastifyRequest }

/**
 * The request cart: every account keeps the titles it means to request, in
 * the order it wants them, and requests as many as its budget allows at
 * once. Also each member's budget, which the owner sets.
 */
@Controller()
export class RequestCartController {
  constructor(
    @Inject(RequestCarts) private readonly carts: RequestCarts,
    @Inject(RequestLimits) private readonly limits: Pick<RequestLimits, 'list' | 'set'>,
    @Inject(Management) private readonly management: Pick<Management, 'canManage'>,
  ) {}

  // Whoever manages Raven requests as often as they like; the budget is the members'.
  private callerOf({ account, request }: CallerOfProps): Caller {
    return { account, isUnlimited: this.management.canManage({ request }) }
  }

  // The caller's cart in request order, and their budget.
  @Header(HEADERS.cacheControl, CACHE_POLICIES.noStore)
  @Get(REQUEST_CART_PATHS.cart)
  cart(@ViewingAccount() account: AccountKey, @Req() request: FastifyRequest): RequestCart {
    return this.carts.cart(this.callerOf({ account, request }))
  }

  // Puts a title at the foot of the caller's cart; 409 once it holds the most it may, or for a title held or requested already.
  @ForViewers()
  @Post(REQUEST_CART_PATHS.cart)
  add(
    @ViewingAccount() account: AccountKey,
    @Req() request: FastifyRequest,
    @RequestViewer() viewer: Viewer,
    @Body(
      routeBody({
        route: ROUTES.addToRequestCart,
        message:
          'Send { type, tmdbId, title, kind, released, poster }: a movie or show no library holds.',
      }),
    )
    title: CartTitle,
  ): RequestCart {
    try {
      return this.carts.add({ ...this.callerOf({ account, request }), title, viewer })
    } catch (error) {
      return answerOf(error)
    }
  }

  // Takes a title out of the caller's cart. Public to the PIN lock: no library holds it.
  @ForViewers()
  @Delete(REQUEST_CART_PATHS.title)
  @Public()
  remove(
    @ViewingAccount() account: AccountKey,
    @Req() request: FastifyRequest,
    @Param(REQUEST_CART_PARAMS.type) type: string,
    @Param(REQUEST_CART_PARAMS.tmdbId) tmdbId: string,
  ): RequestCart {
    return this.carts.remove({
      ...this.callerOf({ account, request }),
      ask: titleAskOf({ type, tmdbId }),
    })
  }

  // Puts the caller's cart in a new order; 400 unless it names every title in it once.
  @ForViewers()
  @Put(REQUEST_CART_PATHS.order)
  order(
    @ViewingAccount() account: AccountKey,
    @Req() request: FastifyRequest,
    @Body(
      routeBody({
        route: ROUTES.orderRequestCart,
        message:
          'Send { titles }: every title of the cart, each { type, tmdbId }, in its new order.',
      }),
    )
    order: RequestCartOrder,
  ): RequestCart {
    try {
      return this.carts.order({ ...this.callerOf({ account, request }), order })
    } catch (error) {
      return answerOf(error)
    }
  }

  // Requests the cart's titles above the budget's line; those below stay, moved to the top.
  @ForViewers()
  @Post(REQUEST_CART_PATHS.checkout)
  checkout(
    @ViewingAccount() account: AccountKey,
    @Req() request: FastifyRequest,
  ): Promise<RequestCheckout> {
    return this.carts.checkout(this.callerOf({ account, request }))
  }

  // The budget every member has and each one the owner set apart.
  @AdminOnly()
  @Header(HEADERS.cacheControl, CACHE_POLICIES.noStore)
  @Get(REQUEST_CART_PATHS.limits)
  listLimits(): RequestLimitsView {
    return this.limits.list()
  }

  // Gives a member a budget of their own, or the default again for null. Public to the PIN lock: an account is in no library.
  @AdminOnly()
  @Put(REQUEST_CART_PATHS.limit)
  @Public()
  setLimit(
    @Param(REQUEST_CART_PARAMS.account) account: string,
    @Body(
      routeBody({
        route: ROUTES.setRequestLimit,
        message: 'Send { dailyLimit }: a whole number of requests a day, or null for the default.',
      }),
    )
    { dailyLimit }: RequestLimitChange,
  ): RequestLimitsView {
    if (!isAccountId(account)) throw new BadRequestException('account must be an account id')
    return this.limits.set({ account, dailyLimit })
  }
}
