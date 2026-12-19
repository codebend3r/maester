import { URL_PROTOCOLS } from '@raven/core'
import type { SourceOutcome } from '@raven/native/headless'
import { HEADERS, HTTP_METHODS } from '@shared/http'

// The first byte of a file, which a server still serving it answers at once.
const FIRST_BYTE = 'bytes=0-0'

// How long the server has to answer for that byte before the stall is taken for its letting go.
const STALL_CHECK_TIMEOUT_MS = 5_000

// The beginnings of an address on the network; anything else (a download's `file:`) is on the device.
const NETWORK_PREFIXES = [URL_PROTOCOLS.http, URL_PROTOCOLS.https].map(
  (protocol) => `${protocol}//`,
)

type PlayerSource = Extract<SourceOutcome, { ok: true }>['source']

type IsServedProps = { source: PlayerSource }

// Whether the server still hands out a stalled direct play's file, by the address and headers the player sends.
export type IsServed = (props: IsServedProps) => Promise<boolean>

// What the check hands `fetch` with the address, as the device's `fetch` types it.
export type FileAsk = NonNullable<Parameters<typeof fetch>[1]>

type FetchFileProps = { uri: string; ask: FileAsk }

// The device's `fetch`, as far as the check reads it.
type FetchFile = (props: FetchFileProps) => Promise<Pick<Response, 'ok'>>

type ServedCheckProps = { fetchFile: FetchFile }

/**
 * Asks for the first byte of the file the player stalls on, by its own address, ticket and
 * headers. An answer means the pass holds and the link is only slow, so the player keeps what it
 * has buffered and waits on; a refusal (a lapsed pass answers 401), no answer within
 * `STALL_CHECK_TIMEOUT_MS` or a failed request means the server let go of it. A downloaded copy
 * on the device is never the server's to let go of, so it always counts as served. Never rejects.
 */
export const servedCheckFor =
  ({ fetchFile }: ServedCheckProps): IsServed =>
  async ({ source }) => {
    if (!NETWORK_PREFIXES.some((prefix) => source.uri.toLowerCase().startsWith(prefix))) {
      return true
    }
    const answered = fetchFile({
      uri: source.uri,
      ask: {
        method: HTTP_METHODS.get,
        headers: { ...source.headers, [HEADERS.range]: FIRST_BYTE },
      },
    }).then(
      (answer) => answer.ok,
      () => false,
    )
    // No answer in time counts as a refusal; the late answer to one byte is left to land unread.
    const unanswered = new Promise<boolean>((resolve) => {
      const timer = setTimeout(() => resolve(false), STALL_CHECK_TIMEOUT_MS)
      answered.then(
        () => clearTimeout(timer),
        () => undefined,
      )
    })
    return Promise.race([answered, unanswered])
  }

export const isStillServed = servedCheckFor({ fetchFile: ({ uri, ask }) => fetch(uri, ask) })
