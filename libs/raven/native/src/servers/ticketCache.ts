import {
  ACCESS_REFUSALS,
  type AccessRefusal,
  type AccessRefusalReason,
  ApiError,
  type ApiClient,
  LOCKED_STATUS,
  ticketRenewAt,
} from '@raven/core'
import { HTTP_STATUSES, isServerErrorStatus } from '@shared/http'

import { accessRefusal, accountRefusalOf } from '@/servers/mediaRefusals'
import type { AppServer } from '@/servers/serverList'
import { TICKETS_OFF_STATUS } from '@/servers/tickets'

export const TICKET_READS = { issued: 'issued', off: 'off', refused: 'refused' } as const

type HeldTicket = { ticket: string; renewAt: number }

/** A video's ticket: one held or just read, none from a server that hands out none, or the server's refusal. */
export type TicketRead =
  | ({ kind: typeof TICKET_READS.issued } & HeldTicket)
  | { kind: typeof TICKET_READS.off }
  | { kind: typeof TICKET_READS.refused; refusal: AccessRefusal }

type RefusalOfProps = { error: unknown; server: AppServer }

/** Why a ticket was not read: the server hands out none, or refused it, in core's words. */
const refusalOf = ({ error, server }: RefusalOfProps): TicketRead => {
  const refused = (refusal: AccessRefusal): TicketRead => ({ kind: TICKET_READS.refused, refusal })
  const refusedFor = (reason: AccessRefusalReason): TicketRead =>
    refused(accessRefusal({ reason, server }))
  // Anything but the server's own answer, a failed network above all, is an outage.
  if (!(error instanceof ApiError)) return refusedFor(ACCESS_REFUSALS.unreachable)
  if (error.status === TICKETS_OFF_STATUS) return { kind: TICKET_READS.off }
  if (error.status === HTTP_STATUSES.unauthorized || error.status === HTTP_STATUSES.forbidden) {
    return refused(accountRefusalOf({ error, server }))
  }
  if (error.status === LOCKED_STATUS) return refusedFor(ACCESS_REFUSALS.locked)
  if (error.status === HTTP_STATUSES.notFound) return refusedFor(ACCESS_REFUSALS.gone)
  // A proxy in front of a restarting server answers 502 or 504.
  if (isServerErrorStatus(error.status)) return refusedFor(ACCESS_REFUSALS.unreachable)
  return refusedFor(ACCESS_REFUSALS.unreadable)
}

type TicketCacheProps = {
  api: Pick<ApiClient, 'getMediaTicket'>
  server: AppServer
  now: () => number
}

/** The ticket for one video: the one held while it is fresh, else one read anew. Never rejects. */
type TicketFor = (mediaId: number) => Promise<TicketRead>

/**
 * One server's media tickets, read per video and renewed `TICKET_RENEW_MS` after each was read,
 * inside an account ticket's five minutes, by `now`. Reads asked for at once share one request.
 */
export const ticketCacheFor = ({ api, server, now }: TicketCacheProps): TicketFor => {
  let held: ReadonlyMap<number, HeldTicket> = new Map()
  let reading: ReadonlyMap<number, Promise<TicketRead>> = new Map()

  const readTicket = (mediaId: number): Promise<TicketRead> => {
    const pending = reading.get(mediaId)
    if (pending !== undefined) return pending
    const read = api
      .getMediaTicket(mediaId)
      .then(
        ({ ticket }): TicketRead => {
          const readAt = now()
          const fresh = { ticket, renewAt: ticketRenewAt({ readAt }) }
          // A ticket past its renewal is never used again, so it goes as another comes.
          const live = [...held].filter(([, kept]) => readAt < kept.renewAt)
          held = new Map([...live, [mediaId, fresh]])
          return { kind: TICKET_READS.issued, ...fresh }
        },
        (error: unknown) => refusalOf({ error, server }),
      )
      .finally(() => {
        reading = new Map([...reading].filter(([id]) => id !== mediaId))
      })
    reading = new Map([...reading, [mediaId, read]])
    return read
  }

  return async (mediaId) => {
    const ticket = held.get(mediaId)
    if (ticket !== undefined && now() < ticket.renewAt) {
      return { kind: TICKET_READS.issued, ...ticket }
    }
    return readTicket(mediaId)
  }
}
