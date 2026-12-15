import { containerMimeType, containerOf, HTTP_METHODS } from '@raven/core'
import { ALLOWED_METHODS } from '@shared/desktop'
import type { Grants } from '@/main/grants'
import {
  CACHE_POLICIES,
  CONTENT_TYPES,
  HEADERS,
  HTTP_STATUSES,
  parseRange,
  RANGE_KINDS,
  RANGE_UNITS,
} from '@shared/http'

// What a granted file is served as: its container's type, or plain bytes for anything else.
export const contentTypeFor = (fileName: string): string =>
  containerMimeType(containerOf(fileName)) ?? CONTENT_TYPES.octetStream

type AnswerProps = {
  status: number
  body?: ReadableStream<Uint8Array> | null
  headers?: Record<string, string>
}

const answer = ({ status, body = null, headers = {} }: AnswerProps): Response =>
  new Response(body, {
    status,
    headers: { ...headers, [HEADERS.contentTypeOptions]: 'nosniff' },
  })

// The host a custom scheme's address names, which is the opaque id it asks for.
export const hostOf = (url: string): string | null => {
  try {
    return new URL(url).host
  } catch {
    return null
  }
}

type ReadRangeProps = { path: string; start: number; end: number }

type CreateFileHandlerProps = {
  grants: Pick<Grants, 'fileOf'>
  stat: (path: string) => Promise<{ size: number } | null>
  readRange: (input: ReadRangeProps) => ReadableStream<Uint8Array>
}

export const createFileHandler = ({
  grants,
  stat,
  readRange,
}: CreateFileHandlerProps): ((request: Request) => Promise<Response>) => {
  return async (request) => {
    if (request.method !== HTTP_METHODS.get && request.method !== HTTP_METHODS.head) {
      return answer({
        status: HTTP_STATUSES.methodNotAllowed,
        headers: { [HEADERS.allow]: ALLOWED_METHODS },
      })
    }
    const host = hostOf(request.url)
    const file = host === null ? null : grants.fileOf(host)
    if (file === null) return answer({ status: HTTP_STATUSES.notFound })
    // The file may have changed since the grant, so its size is read for each request.
    const stats = await stat(file.path).catch(() => null)
    if (stats === null) return answer({ status: HTTP_STATUSES.notFound })

    const { size } = stats
    const isHead = request.method === HTTP_METHODS.head
    const common = {
      [HEADERS.acceptRanges]: RANGE_UNITS.bytes,
      [HEADERS.contentType]: contentTypeFor(file.name),
      [HEADERS.cacheControl]: CACHE_POLICIES.noStore,
    }

    if (size === 0) {
      return answer({
        status: HTTP_STATUSES.ok,
        headers: { ...common, [HEADERS.contentLength]: '0' },
      })
    }

    const range = parseRange({ header: request.headers.get(HEADERS.range), size })
    if (range.kind === RANGE_KINDS.unsatisfiable) {
      return answer({
        status: HTTP_STATUSES.rangeNotSatisfiable,
        headers: {
          ...common,
          [HEADERS.contentLength]: '0',
          [HEADERS.contentRange]: `${RANGE_UNITS.bytes} */${size}`,
        },
      })
    }

    const { start, end } = range.kind === RANGE_KINDS.range ? range : { start: 0, end: size - 1 }
    const headers = {
      ...common,
      [HEADERS.contentLength]: `${end - start + 1}`,
      ...(range.kind === RANGE_KINDS.range && {
        [HEADERS.contentRange]: `${RANGE_UNITS.bytes} ${start}-${end}/${size}`,
      }),
    }
    const status =
      range.kind === RANGE_KINDS.range ? HTTP_STATUSES.partialContent : HTTP_STATUSES.ok
    if (isHead) return answer({ status, headers })
    try {
      return answer({ status, headers, body: readRange({ path: file.path, start, end }) })
    } catch {
      return answer({ status: HTTP_STATUSES.internalServerError })
    }
  }
}
