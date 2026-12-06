import { randomBytes } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { extname } from 'node:path'
import { containerMimeType, MEDIA_PROBE_BYTES, PING_BYTES_PARAM } from '@raven/core'
import { CONTENT_TYPES, HEADERS } from '@shared/http'

const TRICKLE_BYTES = 2048
const TRICKLE_MS = 100
const PROBE_MAX_BYTES = 1_048_576
const RANGE_OUTCOMES = { unsatisfiable: 'unsatisfiable' } as const

const FIXTURE_SIDECAR =
  'WEBVTT\n\n00:00.000 --> 00:14.000\nraven fixture sidecar one\n\n00:14.000 --> 00:29.000\nraven fixture sidecar two\n'

// The container the server names a clip by, from its extension: `mkv`, `mp4`.
export const containerOf = (path: string) => extname(path).slice(1).toLowerCase()

// The type a clip is served as, by its extension as `containerMimeType` knows it; else plain bytes.
const contentTypeOf = (path: string) =>
  containerMimeType(containerOf(path)) ?? CONTENT_TYPES.octetStream

// How many bytes the probe asked for, as the server reads `bytes`.
const probeLengthOf = (query: URLSearchParams): number => {
  const asked = Number(query.get(PING_BYTES_PARAM) ?? MEDIA_PROBE_BYTES)
  if (!Number.isSafeInteger(asked)) return MEDIA_PROBE_BYTES
  return Math.min(Math.max(asked, 1), PROBE_MAX_BYTES)
}

type RangeOfProps = {
  header: string | undefined
  size: number
}

// A `Range` header read as raven's `parseRange` reads it.
const rangeOf = ({
  header,
  size,
}: RangeOfProps): { start: number; end: number } | typeof RANGE_OUTCOMES.unsatisfiable | null => {
  const match = /^bytes=(\d*)-(\d*)/u.exec((header ?? '').trim())
  if (match === null) return null
  const [, rawStart = '', rawEnd = ''] = match
  if (rawStart === '' && rawEnd === '') return null
  if (rawStart === '') {
    const suffix = Number(rawEnd)
    if (suffix === 0) return RANGE_OUTCOMES.unsatisfiable
    return { start: Math.max(0, size - suffix), end: size - 1 }
  }
  const start = Number(rawStart)
  const end = rawEnd === '' ? size - 1 : Math.min(Number(rawEnd), size - 1)
  if (start >= size || end < start) return RANGE_OUTCOMES.unsatisfiable
  return { start, end }
}

// A slowed answer: `finish` sends the rest at once, `stop` leaves it as it is.
type Slowed = { finish: () => void; stop: () => void }

type TrickleProps = {
  response: ServerResponse
  bytes: Buffer
  from: number
  end: number
}

/**
 * Sends `bytes` from `from` to `end` a `TRICKLE_BYTES` chunk every `TRICKLE_MS`: slower
 * than either clip plays, yet each read returns, so mpv can still act on a seek.
 */
const trickle = ({ response, bytes, from, end }: TrickleProps): Slowed => {
  const position = { next: from }
  const timer = setInterval(() => {
    if (response.destroyed) return clearInterval(timer)
    const until = Math.min(position.next + TRICKLE_BYTES, end + 1)
    response.write(bytes.subarray(position.next, until))
    position.next = until
    if (until > end) {
      clearInterval(timer)
      response.end()
    }
  }, TRICKLE_MS)
  return {
    finish: () => {
      clearInterval(timer)
      if (response.destroyed || response.writableEnded) return
      response.end(bytes.subarray(position.next, end + 1))
    },
    stop: () => clearInterval(timer),
  }
}

export const sendSidecar = (response: ServerResponse) => {
  response.writeHead(200, { [HEADERS.contentType]: 'text/vtt; charset=utf-8' })
  response.end(FIXTURE_SIDECAR)
}

type SendPingProps = { response: ServerResponse; query: URLSearchParams }

// The probe's answer: as many random bytes as it asked for, never cached.
export const sendPing = ({ response, query }: SendPingProps) => {
  const length = probeLengthOf(query)
  response.writeHead(200, {
    [HEADERS.contentType]: CONTENT_TYPES.octetStream,
    [HEADERS.contentLength]: length,
    [HEADERS.cacheControl]: 'no-store',
  })
  response.end(randomBytes(length))
}

type SendFileProps = {
  request: IncomingMessage
  response: ServerResponse
  path: string
  bytes: Buffer
}

type ThrottleProps = { byte: number | null }

// How the fixture sends a clip's bytes, by range, and how a test slows or stalls them.
export type FileSender = {
  send: (input: SendFileProps) => void
  /**
   * Slows every file answer that reaches byte `byte` to a trickle from there; `null` sends the
   * rest of each slowed answer at once and slows nothing more.
   */
  throttle: (input: ThrottleProps) => void
  // Slows nothing from now on, leaving each slowed answer where it is.
  unthrottle: () => void
  // From now on every file answer sends its headers and then nothing.
  stall: () => void
  // Stops every slowed answer where it is.
  stopSlowed: () => void
}

export const createFileSender = (): FileSender => {
  let throttleAt: number | null = null
  let isStalled = false
  let slowed: readonly Slowed[] = []

  const send = ({ request, response, path, bytes }: SendFileProps) => {
    const range = rangeOf({ header: request.headers.range, size: bytes.length })
    const common = {
      [HEADERS.acceptRanges]: 'bytes',
      [HEADERS.contentType]: contentTypeOf(path),
    }
    if (range === RANGE_OUTCOMES.unsatisfiable) {
      response.writeHead(416, { ...common, [HEADERS.contentRange]: `bytes */${bytes.length}` })
      response.end()
      return
    }
    const { start, end } = range ?? { start: 0, end: bytes.length - 1 }
    response.writeHead(range === null ? 200 : 206, {
      ...common,
      ...(range === null
        ? {}
        : { [HEADERS.contentRange]: `bytes ${start}-${end}/${bytes.length}` }),
      [HEADERS.contentLength]: end - start + 1,
    })
    if (isStalled) {
      response.flushHeaders()
      return
    }
    const at = throttleAt
    if (at === null || start >= at || end < at) {
      response.end(bytes.subarray(start, end + 1))
      return
    }
    response.write(bytes.subarray(start, at))
    slowed = [...slowed, trickle({ response, bytes, from: at, end })]
  }

  return {
    send,
    throttle: ({ byte }) => {
      throttleAt = byte
      if (byte !== null) return
      const waiting = slowed
      slowed = []
      waiting.forEach(({ finish }) => finish())
    },
    unthrottle: () => {
      throttleAt = null
    },
    stall: () => {
      isStalled = true
    },
    stopSlowed: () => {
      slowed.forEach(({ stop }) => stop())
      slowed = []
    },
  }
}
