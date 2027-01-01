import {
  type HlsWarm,
  type MediaItem,
  PLAYBACK_MODES,
  type WarmAsk,
  resumeAtFor,
  warmLedgerFor,
} from '@raven/core'

import type { PlayWay } from '@/playback/plan'
import type { AccessOutcome } from '@/player/mediaAccess'
import { sourceFor } from '@/player/sources'
import type { Api } from '@/server/server'

type WarmUpsProps = {
  api: Pick<Api, 'fileUrl' | 'hlsUrl'>
  // What opens a video, as the player's own is asked for; one refused is not readied.
  readAccess: (mediaId: number) => Promise<AccessOutcome>
  // Opens a master playlist; its playlist is not read.
  open: (uri: string) => Promise<void>
  now: () => number
  // A warm-up's key; random unless a test names one.
  newKey?: () => string
}

type WarmProps = PlayWay & { media: MediaItem }

type ClaimProps = WarmProps & { start: number }

// What Vega's player asks: the video, its way, its size and where it opens, with the server's own audio.
const askOf = ({ media, mode, quality, start }: ClaimProps): WarmAsk => ({
  mediaId: media.id,
  mode,
  audio: null,
  burn: null,
  quality,
  start,
})

/**
 * Vega's warm-ups: a remux or a transcode has the server open its session from where the video
 * opens and hold it, and the player's first address for the same claims it, so Play starts on
 * a run already converting. A direct play has nothing to ready.
 */
export const warmUpsFor = ({ api, readAccess, open, now, newKey }: WarmUpsProps) => {
  const ledger = warmLedgerFor({ now, newKey })

  const warm = async ({ media, ...way }: WarmProps): Promise<void> => {
    if (way.mode === PLAYBACK_MODES.direct) return
    const start = resumeAtFor({ at: 0, media })
    const read = await readAccess(media.id)
    if (!read.ok) return
    const prepare = ledger.prepare()
    await open(sourceFor({ api, media, ...way, start, access: read.access, warm: prepare }))
    ledger.hold({ ask: askOf({ media, ...way, start }), warm: prepare })
  }

  // The warm-up the player's address claims, taken once and only while its session is still held.
  const claimOf = (props: ClaimProps): HlsWarm | null => ledger.claim(askOf(props))

  return { warm, claimOf }
}
