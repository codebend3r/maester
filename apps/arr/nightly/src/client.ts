import {
  CONTENT_TYPES,
  HEADERS,
  HTTP_STATUSES,
  isSuccessStatus,
  type HttpMethod,
} from '@shared/http'
import { ARR_API_KEY_HEADER, LOCKED_MARKER, TIMING } from '@/constants'
import { KIND_SPECS } from '@/kinds'
import type { Instance } from '@/types'

type RequestArgs = {
  method: HttpMethod
  path: string
  query?: Record<string, string>
  body?: unknown
}

export type ArrClient = {
  instance: Instance
  request: (args: RequestArgs) => Promise<unknown>
}

export type Fetcher = (input: string, init?: RequestInit) => Promise<Response>

type SendArgs = { request: RequestArgs; attempt: number }

type CreateClientArgs = {
  instance: Instance
  fetcher?: Fetcher
  pause?: (ms: number) => Promise<void>
}

const parseBody = (text: string): unknown => {
  try {
    return JSON.parse(text)
  } catch {
    return text
  }
}

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

export const createClient = ({
  instance,
  fetcher = fetch,
  pause = sleep,
}: CreateClientArgs): ArrClient => {
  const send = async ({ request, attempt }: SendArgs): Promise<unknown> => {
    const { method, path, query, body } = request
    const search = query ? `?${new URLSearchParams(query).toString()}` : ''
    const response = await fetcher(
      `${instance.url}${KIND_SPECS[instance.kind].apiBase}${path}${search}`,
      {
        method,
        headers: {
          [ARR_API_KEY_HEADER]: instance.apiKey,
          [HEADERS.contentType]: CONTENT_TYPES.json,
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(TIMING.requestMs),
      },
    )
    const text = await response.text()
    if (isSuccessStatus(response.status)) return parseBody(text)
    const isBusy =
      response.status === HTTP_STATUSES.internalServerError && text.includes(LOCKED_MARKER)
    if (isBusy && attempt < TIMING.retries) {
      await pause(TIMING.backoffMs * (attempt + 1))
      return send({ request, attempt: attempt + 1 })
    }
    throw new Error(`${method} ${path} answered ${response.status}: ${text.slice(0, 200)}`)
  }
  return { instance, request: (request) => send({ request, attempt: 0 }) }
}
