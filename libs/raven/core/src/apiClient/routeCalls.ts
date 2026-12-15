import type { Transport } from '@/apiClient/transport'
import type { QueryEncoder } from '@/routeQueries'
import { CALL_ROUTES, type PathParamName, type Route } from '@/routes'
import { type Guard, isNumber, isRecord, isString } from '@/schema'

// A route's `:name` placeholders, at run time.
const PLACEHOLDER = /:([A-Za-z]+)/g

type NoFields = Record<never, never>

type IsNone<T> = [T] extends [never] ? true : false

// True for a union of more than one member, false for a single one.
type IsUnion<T, U = T> = T extends unknown ? ([U] extends [T] ? false : true) : never

type ParamNameOf<R extends Route> = PathParamName<R['path']>

// What a placeholder holds: what its guard passes where the route names one, else a number.
type ParamValue<R extends Route, N extends string> = R extends {
  params: Readonly<Record<N, Guard<infer V>>>
}
  ? V
  : number

// The values of a route's placeholders, by name.
type ParamsOf<R extends Route> = { readonly [N in ParamNameOf<R>]: ParamValue<R, N> }

type BodyOf<R extends Route> = R['body'] extends Guard<infer B> ? B : NoFields

type QueryOf<R extends Route> = R['query'] extends QueryEncoder<infer Q> ? Q : NoFields

// A query a call may leave out when its encoder takes none.
type QueryArgs<Q> = undefined extends Q ? [query?: Q] : [query: Q]

// What a route without placeholders takes: its body, else its query, else nothing.
type UnplacedArgs<R extends Route> =
  R['body'] extends Guard<infer B>
    ? [body: B]
    : R['query'] extends QueryEncoder<infer Q>
      ? QueryArgs<Q>
      : []

// A route whose one placeholder is all it takes is called with that value alone.
type IsBareValue<R extends Route> = R['body'] extends null
  ? R['query'] extends null
    ? [IsUnion<ParamNameOf<R>>] extends [false]
      ? true
      : false
    : false
  : false

/**
 * What a call takes, read off its route: nothing, its body or its query for a route with no
 * placeholder; the value of its one placeholder for a route that takes nothing else; else one
 * object of its placeholders' values beside its body's fields or its query's.
 */
type CallArgs<R extends Route> =
  IsNone<ParamNameOf<R>> extends true
    ? UnplacedArgs<R>
    : IsBareValue<R> extends true
      ? [value: ParamValue<R, ParamNameOf<R>>]
      : [input: ParamsOf<R> & BodyOf<R> & QueryOf<R>]

// What a call answers: what its route's guard passes, or nothing.
type ReplyOf<R extends Route> = R['reply'] extends Guard<infer T> ? T : void

type CallRoutes = typeof CALL_ROUTES

// One call for each of `CALL_ROUTES`, by the route's name.
export type RouteCalls = {
  [K in keyof CallRoutes]: (...args: CallArgs<CallRoutes[K]>) => Promise<ReplyOf<CallRoutes[K]>>
}

const placeholdersOf = (path: string): string[] =>
  [...path.matchAll(PLACEHOLDER)].map(([, name]) => name ?? '')

// A placeholder's value, which must be text or a number to go in a path.
const pathValueOf = (value: unknown): string | number => {
  if (isString(value) || isNumber(value)) return value
  throw new TypeError('A call was handed a path value that is not text or a number.')
}

type CallParts = {
  params: Record<string, string | number>
  query: Record<string, string>
  body: unknown
}

type PartsOfProps = { route: Route; input: unknown }

/**
 * A call's one argument split as `CallArgs` put it together: the placeholders' values out of
 * the object it is, and the rest its body or its query.
 */
const partsOf = ({ route, input }: PartsOfProps): CallParts => {
  const names = placeholdersOf(route.path)
  const [only] = names
  if (only === undefined) {
    return {
      params: {},
      query: route.query?.encode(input) ?? {},
      body: route.body === null ? undefined : input,
    }
  }
  if (names.length === 1 && route.body === null && route.query === null) {
    return { params: { [only]: pathValueOf(input) }, query: {}, body: undefined }
  }
  if (!isRecord(input)) throw new TypeError(`A call to ${route.path} takes an object.`)
  const rest = Object.fromEntries(Object.entries(input).filter(([key]) => !names.includes(key)))
  return {
    params: Object.fromEntries(names.map((name) => [name, pathValueOf(input[name])])),
    query: route.query?.encode(rest) ?? {},
    body: route.body === null ? undefined : rest,
  }
}

type CallOfProps = { transport: Transport; route: Route }

const callOf =
  ({ transport, route }: CallOfProps) =>
  (input?: unknown): Promise<unknown> =>
    transport.callRoute({ route, ...partsOf({ route, input }) })

/**
 * Whether `value` holds a call for every route. Each call's arguments and answer are its
 * route's: `callOf` splits them by the route and its guard checks the answer.
 */
const isRouteCalls = (value: unknown): value is RouteCalls =>
  isRecord(value) && Object.keys(CALL_ROUTES).every((name) => typeof value[name] === 'function')

// Every plain call, one for each route, made from the route alone.
export const routeCallsFor = (transport: Transport): RouteCalls => {
  const calls = Object.fromEntries(
    Object.entries(CALL_ROUTES).map(([name, route]) => [name, callOf({ transport, route })]),
  )
  if (!isRouteCalls(calls)) throw new Error('A route was left without a call.')
  return calls
}
