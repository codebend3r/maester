/**
 * Query strings without `URLSearchParams`, which is a DOM and Node global
 * rather than part of the language, so this library cannot assume it.
 */
export const toQueryString = (params: Record<string, string>): string =>
  Object.entries(params)
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`)
    .join('&')

type PathWithQueryProps = { path: string; query: Record<string, string> }

// `path` with `query` after whatever query it has, or `path` alone when `query` is empty.
export const pathWithQuery = ({ path, query }: PathWithQueryProps): string => {
  if (Object.keys(query).length === 0) return path
  return `${path}${path.includes('?') ? '&' : '?'}${toQueryString(query)}`
}

// An address with no slash at its end, ready for a path that starts with one.
export const withoutTrailingSlash = (address: string): string => address.replace(/\/+$/, '')

type FillPathProps = { path: string; params: Record<string, string | number> }

// A route's `:param` placeholders filled in, each value escaped: `/api/media/:id` to `/api/media/7`.
export const fillPath = ({ path, params }: FillPathProps): string =>
  Object.entries(params).reduce(
    (filled, [name, value]) => filled.replace(`:${name}`, encodeURIComponent(String(value))),
    path,
  )

const decode = (part: string): string => decodeURIComponent(part.replace(/\+/g, ' '))

export const fromQueryString = (query: string): Record<string, string> =>
  Object.fromEntries(
    query
      .replace(/^\?/, '')
      .split('&')
      .filter((pair) => pair !== '')
      .map((pair) => {
        const [key = '', value = ''] = pair.split('=')
        return [decode(key), decode(value)]
      }),
  )
