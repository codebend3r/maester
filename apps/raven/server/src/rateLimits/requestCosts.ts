import { Inject, Injectable } from '@nestjs/common'
import { CLOCK, type Clock } from '@/clock'
import { keepLatest } from '@/keepLatest'

/**
 * How much of the server's one thread a client may take: `burstMs` at once, given back at
 * `msPerSecond`. A page's reads cost it tens of milliseconds, a hundred or two with everything to
 * read afresh after a scan, and several times that on the small processor of a NAS, so there is
 * room for a viewer who opens page after page on one. Someone asking for the costliest reads
 * without pause is held to under half of the thread, whatever they ask for and however few
 * requests it takes, and everyone else has the rest.
 */
export const COST_BUDGET = { burstMs: 20_000, msPerSecond: 400 } as const

// The most clients whose time is counted at once, the one heard from longest ago going first.
const MAX_CLIENTS = 10_000

const SECOND_MS = 1_000

type Spent = { ms: number; at: number }

type RequestCostsBindProps = { request: object; client: string }

type RequestCostsForProps = { request: object }

type RequestCostsChargeProps = { request: object; ms: number }

type RequestCostsMeasuredProps<T> = { request: object; work: () => T }

/**
 * The time each client's reads kept the server's thread, in memory. SQLite answers on that thread,
 * so while one slow read runs no one else is answered: a count of requests treats a poster and a
 * library's whole listing alike, and this tells them apart. `RequestCostGuard` says whose time a
 * request takes, `RequestCostMeter` counts what its handler took, and work a handler leaves for
 * later counts itself through `measured`.
 */
@Injectable()
export class RequestCosts {
  private readonly spent = new Map<string, Spent>()
  private readonly clients = new WeakMap<object, string>()

  constructor(@Inject(CLOCK) private readonly clock: Clock) {}

  // Counts `request`'s time against `client` from here on; one bound to no one costs no one.
  bind({ request, client }: RequestCostsBindProps): void {
    this.clients.set(request, client)
  }

  isCounted({ request }: RequestCostsForProps): boolean {
    return this.clients.has(request)
  }

  // How long until the request's client is back inside its budget; 0 while it is.
  waitMs({ request }: RequestCostsForProps): number {
    const client = this.clients.get(request)
    if (client === undefined) return 0
    const over = this.owedBy(client) - COST_BUDGET.burstMs
    return over <= 0 ? 0 : Math.ceil((over / COST_BUDGET.msPerSecond) * SECOND_MS)
  }

  charge({ request, ms }: RequestCostsChargeProps): void {
    const client = this.clients.get(request)
    if (client === undefined) return
    const value = { ms: this.owedBy(client) + ms, at: this.clock.now() }
    keepLatest({ kept: this.spent, key: client, value, most: MAX_CLIENTS })
  }

  // Runs `work`, which must not wait for anything, and counts the time it took.
  measured<T>({ request, work }: RequestCostsMeasuredProps<T>): T {
    const startedAt = performance.now()
    try {
      return work()
    } finally {
      this.charge({ request, ms: performance.now() - startedAt })
    }
  }

  // What a client has yet to have given back of the time it took.
  private owedBy(client: string): number {
    const spent = this.spent.get(client)
    if (spent === undefined) return 0
    const givenBack = ((this.clock.now() - spent.at) / SECOND_MS) * COST_BUDGET.msPerSecond
    return Math.max(0, spent.ms - givenBack)
  }
}
