import {
  type ApiClient,
  MEDIA_PROBE_BYTES,
  MEDIA_PROBE_TIMEOUT_MS,
  type MediaOrigin,
  type MediaOriginsAnswer,
  type OriginProbe,
  type PlayNetwork,
  pickOrigin,
  serverOriginOf,
} from '@raven/core'

type ProbeFetchProps = {
  url: string
  timeoutMs: number
}

type ProbeAnswer = { ok: boolean; bytes: number; elapsedMs: number }

/**
 * One origin's ping, read to its end within `timeoutMs`: whether it answered 2xx, how many bytes
 * came, and how long the whole of it took. React Native's `fetch` hands a response over only once
 * its body has arrived, so the wait for the first byte cannot be told apart from the transfer.
 */
export type ProbeFetch = (input: ProbeFetchProps) => Promise<ProbeAnswer>

type WatchNetworkProps = { onChange: () => void }

/** Calls `onChange` whenever the device moves to another network, until the returned stop is called. */
export type WatchNetwork = (input: WatchNetworkProps) => () => void

/** The origin picked to play from, null for none, and the server's word on remote play (null when it says nothing). */
type Picked = Pick<PlayNetwork, 'remote'> & { origin: MediaOrigin | null }

/** What a server whose origins cannot be read lists: nothing, and no word on remote play. */
const NOTHING_LISTED: MediaOriginsAnswer = { origins: [], remote: null }

type OriginPickerProps = {
  api: Pick<ApiClient, 'getMediaOrigins' | 'pingUrl'>
  probe: ProbeFetch
  watchNetwork: WatchNetwork
}

type OriginPicker = {
  /** The held pick, or a fresh one; never rejects. */
  pickOf: () => Promise<Picked>
  /** Stops watching the network. */
  close: () => void
}

/**
 * The origin one server's videos play from: the origins `getMediaOrigins` lists, probed on first
 * use and again on each change of network, the fastest by core's `pickOrigin`. The pick is held as
 * a promise, so sources asked for at once share one read and one probe. A probe that picks none is
 * not kept: the next source probes again, so an origin that comes back is used without waiting for
 * the network to change.
 */
export const originPickerFor = ({ api, probe, watchNetwork }: OriginPickerProps): OriginPicker => {
  let pick: Promise<Picked> | null = null

  const measure = async (origin: MediaOrigin): Promise<OriginProbe | null> => {
    try {
      const answer = await probe({
        url: api.pingUrl({ origin }),
        timeoutMs: MEDIA_PROBE_TIMEOUT_MS,
      })
      if (!answer.ok || answer.bytes < MEDIA_PROBE_BYTES) return null
      // A ping that lands within the clock's tick has no measurable time; a millisecond keeps the rate finite.
      const elapsedMs = Math.max(answer.elapsedMs, 1)
      return { origin, firstByteMs: elapsedMs, bytesPerSecond: answer.bytes / (elapsedMs / 1000) }
    } catch {
      return null
    }
  }

  /** Never rejects: a server that lists nothing readable, or whose origins all fail, picks none. */
  const pickFor = async (): Promise<Picked> => {
    const { origins, remote } = await api.getMediaOrigins().catch(() => NOTHING_LISTED)
    // The server's word is never taken as it comes: React Native's `fetch` reads `file:` too.
    const trusted = origins.flatMap((origin) => {
      const url = serverOriginOf(origin.url)
      return url === null ? [] : [{ kind: origin.kind, url }]
    })
    const probes = await Promise.all(trusted.map(measure))
    return { origin: pickOrigin(probes.filter((each) => each !== null)), remote }
  }

  /** A fresh pick to hold, let go of once it turns out to be none, so the next source asks again. */
  const freshPick = (): Promise<Picked> => {
    const next: Promise<Picked> = pickFor().then((picked) => {
      if (picked.origin === null && pick === next) pick = null
      return picked
    })
    return next
  }

  const close = watchNetwork({
    onChange: () => {
      if (pick !== null) pick = freshPick()
    },
  })

  return {
    pickOf: () => {
      pick ??= freshPick()
      return pick
    },
    close,
  }
}
