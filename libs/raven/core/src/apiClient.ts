import { pictureCalls } from '@/apiClient/pictures'
import { playbackCalls } from '@/apiClient/playback'
import { routeCallsFor } from '@/apiClient/routeCalls'
import { shapedCallsFor } from '@/apiClient/shapedCalls'
import { type BaseUrl, createTransport, type FetchLike } from '@/apiClient/transport'
import { isServerEvent, type ServerEvent } from '@/contract'
import { decoded } from '@/schema'

export { thumbnailPath } from '@/apiClient/pictures'
export {
  ApiError,
  type BaseUrl,
  type FetchInit,
  type FetchLike,
  type FetchResponse,
  isLockedError,
  isNotFoundError,
  LOCKED_STATUS,
  type MediaAccess,
  type TicketedOrigin,
} from '@/apiClient/transport'

// One message off the server's event stream, or null for anything this client does not know.
export const parseServerEvent = (data: string): ServerEvent | null => {
  try {
    return decoded({ guard: isServerEvent, value: JSON.parse(data) })
  } catch {
    return null
  }
}

export type ApiClient = ReturnType<typeof createApiClient>

type CreateApiClientProps = {
  baseUrl?: BaseUrl
  fetch: FetchLike
  accessToken?: () => string | null
  pictureCdn?: string | null
}

/**
 * Every call a client makes to the media server: one for each of `CALL_ROUTES`, made from the
 * route, those `shapedCalls` reshapes, and the addresses `pictures` and `playback` build. `baseUrl` is '' for a web app served by the server
 * itself, or the server's origin for anything running elsewhere (a native
 * app, the Vite dev server behind a proxy), or a getter of either for a
 * client that follows whichever server is active. `pictureCdn` is the path of an
 * image CDN on the page's own site, such as Netlify's `/.netlify/images`:
 * capability pictures then go through it, which resizes them to the width
 * asked and re-encodes them as AVIF or WebP at the edge, and keeps each one
 * there for the next viewer.
 */
export const createApiClient = ({
  baseUrl = '',
  fetch,
  accessToken = () => null,
  pictureCdn = null,
}: CreateApiClientProps) => {
  const transport = createTransport({ baseUrl, fetch, accessToken })
  const calls = routeCallsFor(transport)
  return {
    ...calls,
    ...shapedCallsFor(calls),
    ...pictureCalls({ transport, pictureCdn }),
    ...playbackCalls(transport),
  }
}
