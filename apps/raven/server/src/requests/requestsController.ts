import {
  BadGatewayException,
  Body,
  ConflictException,
  Controller,
  Get,
  Header,
  Inject,
  Param,
  Post,
  Req,
  ServiceUnavailableException,
} from '@nestjs/common'
import {
  type MemberRequest,
  type TitleHolding,
  type TitleRequest,
  type TitleRequests,
  REQUEST_HOLDING_PATH,
  REQUEST_PATHS,
  REQUEST_STATUSES,
  UPCOMING_TITLE_PARAMS,
  type TitleRequestAsk,
  ROUTES,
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
import { ARR_ERROR_KINDS, ArrError } from '@/requests/arrClient'
import { DownloadRequests, RequestRefusal } from '@/requests/downloadRequests'
import { LIBRARY_HOLDINGS, LibraryTitles } from '@/upcoming/libraryTitles'
import { titleAskOf } from '@/upcoming/titleAsk'
import { routeBody } from '@/routeBody'

// An arr's failure or a refused request as the route answers it; anything else is thrown on.
const answerOf = (error: unknown): never => {
  if (error instanceof RequestRefusal) throw new ConflictException(error.message)
  if (error instanceof ArrError && error.kind === ARR_ERROR_KINDS.off) {
    throw new ServiceUnavailableException(error.message)
  }
  if (error instanceof ArrError) throw new BadGatewayException(error.message)
  throw error
}

type Requests = Pick<DownloadRequests, 'list' | 'everyone' | 'holding' | 'request'>

// What a title held only by a library locked to the caller answers: what one nobody holds does.
const UNTOLD = { status: null, libraryItemId: null } as const satisfies TitleHolding

// Coming soon's requests: members ask for a title to be downloaded for everyone.
@Controller()
export class RequestsController {
  constructor(
    @Inject(DownloadRequests) private readonly requests: Requests,
    @Inject(Management) private readonly management: Pick<Management, 'canManage'>,
    @Inject(LibraryTitles) private readonly library: Pick<LibraryTitles, 'holdingOf'>,
  ) {}

  // Every request and where it stands, and the caller's own budget. No library holds any of it.
  @Header(HEADERS.cacheControl, CACHE_POLICIES.noStore)
  @Get(REQUEST_PATHS.requests)
  list(
    @ViewingAccount() account: AccountKey,
    @Req() request: FastifyRequest,
  ): Promise<TitleRequests> {
    return this.requests.list({ account, isUnlimited: this.management.canManage({ request }) })
  }

  // Every account's requests and whose each was, for the owner alone: the one read of requests that names accounts.
  @AdminOnly()
  @Header(HEADERS.cacheControl, CACHE_POLICIES.noStore)
  @Get(REQUEST_PATHS.everyone)
  everyone(@ViewingAccount() account: AccountKey): Promise<MemberRequest[]> {
    return this.requests.everyone({ account })
  }

  /**
   * Whether a library or the title's arr holds it already, so the page opens
   * it or says it is requested instead of offering the button. A title in a
   * library asks its arr nothing. Public to the PIN lock: a title only a
   * library locked to the caller holds reads as one no library does, and its
   * arr is not asked either, since a finished download would give it away.
   */
  @Header(HEADERS.cacheControl, CACHE_POLICIES.noStore)
  @Get(REQUEST_HOLDING_PATH)
  @Public()
  async holding(
    @Param(UPCOMING_TITLE_PARAMS.type) type: string,
    @Param(UPCOMING_TITLE_PARAMS.tmdbId) tmdbId: string,
    @RequestViewer() viewer: Pick<Viewer, 'seenItems'>,
  ): Promise<TitleHolding> {
    const ask = titleAskOf({ type, tmdbId })
    const held = this.library.holdingOf({ ask, viewer })
    switch (held.kind) {
      case LIBRARY_HOLDINGS.seen:
        return { status: REQUEST_STATUSES.downloaded, libraryItemId: held.itemId }
      case LIBRARY_HOLDINGS.hidden:
        return UNTOLD
      case LIBRARY_HOLDINGS.none:
        return { ...(await this.requests.holding(ask).catch(answerOf)), libraryItemId: null }
      default: {
        const unknown: never = held
        return unknown
      }
    }
  }

  // Asks for `{ type, tmdbId }` to be downloaded; 409 once someone has or its arr holds it already, or while the caller's budget is spent, which whoever manages Raven has none of.
  @ForViewers()
  @Post(REQUEST_PATHS.requests)
  async create(
    @ViewingAccount() account: AccountKey,
    @Req() request: FastifyRequest,
    @Body(
      routeBody({
        route: ROUTES.requestDownload,
        message: 'Send { type, tmdbId }: a movie or show and its TMDB id.',
      }),
    )
    ask: TitleRequestAsk,
  ): Promise<TitleRequest> {
    // Whoever manages Raven asks as often as they like; the budget is the members'.
    return this.requests
      .request({ account, ask, isUnlimited: this.management.canManage({ request }) })
      .catch(answerOf)
  }
}
