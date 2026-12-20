/**
 * The HTTP vocabulary the Edge Functions share. Deno resolves their imports through each
 * function's deno.json and reads no Bun workspace package, so the names `@shared/http` holds are
 * kept here once, under the same keys, for every function to import as `@/http`.
 */
export const HTTP_METHODS = { get: 'GET', options: 'OPTIONS', post: 'POST' } as const

export const HTTP_STATUSES = {
  ok: 200,
  noContent: 204,
  badRequest: 400,
  unauthorized: 401,
  methodNotAllowed: 405,
  internalServerError: 500,
  badGateway: 502,
} as const

export const HEADERS = {
  accessControlAllowHeaders: 'access-control-allow-headers',
  accessControlAllowMethods: 'access-control-allow-methods',
  accessControlAllowOrigin: 'access-control-allow-origin',
  accessControlMaxAge: 'access-control-max-age',
  // The project's key, which Supabase's own routes read beside the bearer token.
  apiKey: 'apikey',
  authorization: 'authorization',
  cacheControl: 'cache-control',
  contentType: 'content-type',
} as const

export const CONTENT_TYPES = { json: 'application/json' } as const

export const CACHE_POLICIES = { noStore: 'no-store' } as const
