import { CONTENT_TYPES, HEADERS } from '@shared/server'
import type { OutboundFetch } from '@/outboundFetch'
import { RAVEN_USER_AGENT } from '@/music/userAgent'

// One call may take this long before the service counts as away.
const TIMEOUT_MS = 10_000

// What every music service is asked with: JSON, and the `User-Agent` each asks a client to name itself by.
const SERVICE_HEADERS = {
  [HEADERS.accept]: CONTENT_TYPES.json,
  [HEADERS.userAgent]: RAVEN_USER_AGENT,
} as const

type ServiceRequestProps = { fetch: OutboundFetch; url: string }

// A music service's answer at `url`, asked with `SERVICE_HEADERS` and given ten seconds.
export const serviceRequest = ({ fetch, url }: ServiceRequestProps): Promise<Response> =>
  fetch({ url, init: { headers: SERVICE_HEADERS, signal: AbortSignal.timeout(TIMEOUT_MS) } })

/**
 * A music service's JSON answer at `url`, asked as `serviceRequest` asks; null for an answer
 * that is not ok. A service that does not answer at all rejects.
 */
export const serviceJson = async (props: ServiceRequestProps): Promise<unknown> => {
  const response = await serviceRequest(props)
  return response.ok ? response.json() : null
}
