import { type AccessRefusal, MEDIA_ORIGIN_KINDS, type MediaAccess } from '@raven/core'
import { TICKET_READS, accessTokenNow, askTicket } from '@raven/native/account'

import { useAccountSession } from '@/account/session'
import { RAVEN_SERVER } from '@/server/ravenServer'
import { api } from '@/server/server'

// What opens a video: its ticket, null where nobody signs in or the server hands out none.
export type GrantedAccess = { ok: true; access: MediaAccess | null }

// What opens a video, or the server's refusal: the outcome the playback session takes as it is.
export type AccessOutcome = GrantedAccess | AccessRefusal

const OPEN = { ok: true, access: null } as const satisfies GrantedAccess

/**
 * What opens a video for the signed-in account: a ticket asked afresh, since one lasts minutes,
 * which rides in the video's address because Vega's player sends no header of the app's.
 */
export const readMediaAccess = async (mediaId: number): Promise<AccessOutcome> => {
  if (accessTokenNow({ session: useAccountSession }) === null) return OPEN
  const read = await askTicket({ api, server: RAVEN_SERVER, mediaId })
  switch (read.kind) {
    case TICKET_READS.issued:
      return {
        ok: true,
        access: {
          origin: { kind: MEDIA_ORIGIN_KINDS.public, url: RAVEN_SERVER.origin },
          ticket: read.ticket,
        },
      }
    case TICKET_READS.off:
      return OPEN
    case TICKET_READS.refused:
      return read.refusal
    default: {
      const unreachable: never = read
      return unreachable
    }
  }
}
