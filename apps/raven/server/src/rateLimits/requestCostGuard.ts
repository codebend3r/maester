import { type CanActivate, type ExecutionContext, Inject, Injectable } from '@nestjs/common'
import { HTTP_METHODS } from '@shared/server'
import type { FastifyReply, FastifyRequest } from 'fastify'
import { ACCOUNT_REQUIREMENTS, accountRuleOf } from '@/auth/accountGuard'
import { AuthSessions, accountOf } from '@/auth/authSessions'
import { SERVER_CONFIG, type ServerConfig } from '@/config'
import { rateKeyOf } from '@/rateLimits/limitRavenRequests'
import { TOO_MANY_MESSAGES } from '@/rateLimits/limitRequests'
import { RATE_TIERS, isUnmetered, rateTierOf } from '@/rateLimits/rateTiers'
import { refuse } from '@/rateLimits/refuse'
import { RequestCosts } from '@/rateLimits/requestCosts'
import { isLanRequest } from '@/remoteAccess/clientNetwork'
import type { MarkTargets } from '@/routeMarks'

const READS: ReadonlySet<string> = new Set([HTTP_METHODS.get, HTTP_METHODS.head])

type IsCostedProps = { method: string; targets: MarkTargets }

/**
 * Whether a route's time is counted: a read of the `standard` tier an account is asked for. What
 * anyone may ask, and an account's own standing, are left out, so a client past its budget still
 * learns who it is; the `strict` and `media` tiers have limits of their own.
 */
const isCosted = ({ method, targets }: IsCostedProps): boolean => {
  const { requirement } = accountRuleOf(targets)
  return (
    READS.has(method) &&
    rateTierOf(targets) === RATE_TIERS.standard &&
    !isUnmetered(targets) &&
    requirement !== ACCOUNT_REQUIREMENTS.anyone &&
    requirement !== ACCOUNT_REQUIREMENTS.session
  )
}

/**
 * Holds each client to its share of the server's thread (`COST_BUDGET`), after the account gate, so
 * an account is the one the gate verified: at home too, since one member's reads hold up everyone's
 * wherever they are made. A server without accounts counts by address, and its home network, one
 * household, not at all.
 */
@Injectable()
export class RequestCostGuard implements CanActivate {
  constructor(
    @Inject(AuthSessions) private readonly auth: Pick<AuthSessions, 'callerOf'>,
    @Inject(RequestCosts) private readonly costs: RequestCosts,
    @Inject(SERVER_CONFIG) private readonly config: ServerConfig,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const http = context.switchToHttp()
    const request = http.getRequest<FastifyRequest>()
    const targets = [context.getHandler(), context.getClass()]
    if (!isCosted({ method: request.method, targets })) return true
    const client = await this.clientOf(request)
    if (client === null) return true
    this.costs.bind({ request, client })
    const waitMs = this.costs.waitMs({ request })
    if (waitMs === 0) return true
    return refuse({
      reply: http.getResponse<FastifyReply>(),
      retryAfterS: Math.ceil(waitMs / 1000),
      message: TOO_MANY_MESSAGES.costly,
    })
  }

  private async clientOf(request: FastifyRequest): Promise<string | null> {
    const account = accountOf(this.auth.callerOf({ request }))
    if (account !== null) return account.id
    if (isLanRequest({ request })) return null
    return rateKeyOf({
      request,
      tier: RATE_TIERS.standard,
      proxySecret: this.config.remoteAccess.proxySecret,
    })
  }
}
