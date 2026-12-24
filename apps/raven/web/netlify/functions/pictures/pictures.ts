import { DEFAULT_SERVER_ORIGIN, PICTURE_WIDTH_PARAM } from '@raven/core'
import { CACHE_POLICIES, CONTENT_TYPES, HEADERS, HTTP_STATUSES } from '@shared/http'

// Netlify's own headers, beside the shared `HEADERS`.
const NETLIFY_HEADERS = {
  cacheId: 'netlify-cache-id',
  cdnCacheControl: 'netlify-cdn-cache-control',
} as const

// Kept by every Netlify edge node through the shared durable cache.
const DURABLE_POLICY = 'public, durable, max-age=31536000, immutable'

// Opts the pictures out of the purge every deploy runs, since an address never changes what it names.
const CACHE_ID = 'raven-pictures'

type UpstreamInit = { method: string }

// The one call the function makes to Raven; `fetch` is one.
type FetchUpstream = (url: URL, init: UpstreamInit) => Promise<Response>

const KEPT_HEADERS = {
  [HEADERS.cacheControl]: CACHE_POLICIES.immutable,
  [NETLIFY_HEADERS.cdnCacheControl]: DURABLE_POLICY,
  [NETLIFY_HEADERS.cacheId]: CACHE_ID,
} as const

const UNCACHED_HEADERS = {
  [HEADERS.cacheControl]: CACHE_POLICIES.noStore,
  [NETLIFY_HEADERS.cdnCacheControl]: CACHE_POLICIES.noStore,
} as const

// The one query a picture's address may carry, a width, which the server checks against its few.
const WIDTH = /^\d{2,4}$/

type PictureAddressProps = { pathname: string; origin: string; width: string | null }

// Raven's address of a picture, at `width` when one is given.
const pictureAddress = ({ pathname, origin, width }: PictureAddressProps): URL =>
  new URL(width === null ? pathname : `${pathname}?${PICTURE_WIDTH_PARAM}=${width}`, origin)

type ProxyPictureProps = {
  request: Request
  // Raven's public origin, the one `netlify.toml` proxies /api to.
  origin: string
  fetchUpstream: FetchUpstream
}

/**
 * One of Raven's capability pictures, fetched from Raven. The `/api` proxy in
 * `netlify.toml` is cached by each edge node on its own and emptied by every
 * deploy, so a picture went back to Raven, through the NAS's upload, on most
 * requests. A function's `durable` response is shared by every node instead.
 * The address names the picture's version, so a kept copy never goes stale,
 * and anyone may keep it (`PicturesController`). A refusal is passed on uncached.
 * A server too old to keep the width asked refuses it (400): the picture then
 * comes at its own width, uncached, so the site still shows it until the
 * server is updated.
 */
export const proxyPicture = async ({
  request,
  origin,
  fetchUpstream,
}: ProxyPictureProps): Promise<Response> => {
  // The path and a width alone: nothing else of the query reaches Raven.
  const { pathname, searchParams } = new URL(request.url)
  const { method } = request
  const asked = searchParams.get(PICTURE_WIDTH_PARAM)
  const width = asked !== null && WIDTH.test(asked) ? asked : null
  const first = await fetchUpstream(pictureAddress({ pathname, origin, width }), { method })
  const isWidthRefused = width !== null && first.status === HTTP_STATUSES.badRequest
  const upstream = isWidthRefused
    ? await fetchUpstream(pictureAddress({ pathname, origin, width: null }), { method })
    : first
  return new Response(upstream.body, {
    status: upstream.status,
    headers: {
      [HEADERS.contentType]: upstream.headers.get(HEADERS.contentType) ?? CONTENT_TYPES.octetStream,
      ...(upstream.ok && !isWidthRefused ? KEPT_HEADERS : UNCACHED_HEADERS),
    },
  })
}

// Netlify runs a function through its default export and routes by `config`.
export default (request: Request): Promise<Response> =>
  proxyPicture({ request, origin: DEFAULT_SERVER_ORIGIN, fetchUpstream: fetch })

// Ahead of the `/api/*` proxy in `netlify.toml`, which still carries every other call.
export const config = { path: '/api/pictures/*', method: ['GET', 'HEAD'] }
