import {
  HLS_PREPARED_MS,
  HLS_WARM_KINDS,
  type HlsWarm,
  type PlaybackMode,
  type StreamQuality,
} from '@/contract'

/**
 * How long after a warm-up the player still claims its session: under the server's
 * `HLS_PREPARED_MS`, so a claim never names a session the server has just ended.
 */
export const WARM_CLAIM_MS = HLS_PREPARED_MS - 10_000

// A warm-up's key for the server: 24 letters and digits, unguessable enough for a key its account alone may claim.
export const newWarmKey = (): string =>
  Array.from({ length: 24 }, () => Math.floor(Math.random() * 36).toString(36)).join('')

/**
 * What a warm-up asked of the server, which the player's first source must ask alike to claim
 * its session: the video, its way, its audio, its burn, its size and where it opens.
 */
export type WarmAsk = {
  mediaId: number
  mode: PlaybackMode
  audio: number | null
  burn: string | null
  quality: StreamQuality | null
  // Where the player opens, in seconds; the server converts from the whole second.
  start: number
}

// One text per ask, so a warm-up and its claim match by what they ask, whoever builds it.
const askKeyOf = ({ mediaId, mode, audio, burn, quality, start }: WarmAsk): string =>
  JSON.stringify([mediaId, mode, audio, burn, quality, Math.floor(Math.max(0, start))])

type WarmLedgerProps = {
  now: () => number
  // A warm-up's key; random unless a test names one.
  newKey?: () => string
}

type HoldProps = {
  ask: WarmAsk
  // The warm-up `prepare` handed the master.
  warm: HlsWarm
}

export type WarmLedger = {
  // A new warm-up's side of the master's address: a fresh key to hold its session under.
  prepare: () => HlsWarm
  // Notes a session the server now holds for `ask`, once its master has answered.
  hold: (props: HoldProps) => void
  // The warm-up the player's ask claims, taken once and only while its session is still held.
  claim: (ask: WarmAsk) => HlsWarm | null
}

/**
 * The warm-ups a client opened, by what each asked for, so the player's first master for the
 * same claims the session the server holds for it. Every native client keeps one: the device
 * app's media access and Vega's player alike.
 */
export const warmLedgerFor = ({ now, newKey = newWarmKey }: WarmLedgerProps): WarmLedger => {
  const held = new Map<string, { key: string; at: number }>()
  return {
    prepare: () => ({ kind: HLS_WARM_KINDS.prepare, key: newKey() }),
    hold: ({ ask, warm }) => {
      held.set(askKeyOf(ask), { key: warm.key, at: now() })
    },
    claim: (ask) => {
      const asked = askKeyOf(ask)
      const warmed = held.get(asked)
      held.delete(asked)
      if (warmed === undefined || now() - warmed.at >= WARM_CLAIM_MS) return null
      return { kind: HLS_WARM_KINDS.prepared, key: warmed.key }
    },
  }
}
