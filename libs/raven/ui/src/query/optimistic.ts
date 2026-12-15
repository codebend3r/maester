import {
  type DataTag,
  type MutationKey,
  type QueryClient,
  type QueryFilters,
  type QueryKey,
  hashKey,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query'
import { useState } from 'react'
import type { Guard } from '@raven/core'

// A write an edit would make: to the query `queryKey` names, whose data it changes.
type Write = { queryKey: QueryKey; write: () => void }

/**
 * One change to the cache. It plans a write only for each query whose data
 * it would change, so a query it leaves as it was is not touched: no fetch
 * called off, nothing marked fresh.
 */
export type Edit = { plan: (queryClient: QueryClient) => Write[] }

// What the edits of a change replaced, to put back if the server refuses it.
type Snapshot = ReadonlyArray<readonly [QueryKey, unknown]>

type EditAllProps<T> = {
  filters: QueryFilters
  // What each query must hold to be edited: a query holding anything else is left as it is.
  is: Guard<T>
  update: (data: NoInfer<T>) => NoInfer<T>
}

/**
 * An edit to every query `filters` find whose data `is` passes, as every listing of a library
 * holds. `update` hands back the very same data where it changes nothing.
 */
export const editAll = <T>({ filters, is, update }: EditAllProps<T>): Edit => ({
  plan: (queryClient) =>
    queryClient
      .getQueriesData(filters)
      .filter(([, data]) => is(data) && update(data) !== data)
      .map(([queryKey]) => ({
        queryKey,
        write: () =>
          queryClient.setQueryData(queryKey, (held: unknown) => (is(held) ? update(held) : held)),
      })),
})

type EditProps<T> = {
  queryKey: DataTag<QueryKey, T, Error>
  update: (data: T) => T
}

// An edit to the one query `queryKey` names, its data typed as that query's.
export const edit = <T>({ queryKey, update }: EditProps<T>): Edit => ({
  plan: (queryClient) => {
    const data = queryClient.getQueryData(queryKey)
    if (data === undefined || update(data) === data) return []
    return [
      {
        queryKey,
        write: () =>
          queryClient.setQueryData(queryKey, (held) => (held === undefined ? held : update(held))),
      },
    ]
  },
})

type ApplyEditsProps = {
  queryClient: QueryClient
  edits: readonly Edit[]
}

/**
 * Shows a change before the server answers: every query it changes has any
 * fetch in flight called off, so an older answer cannot land over it, then
 * takes the change. What each held before comes back.
 */
const applyEdits = async ({ queryClient, edits }: ApplyEditsProps): Promise<Snapshot> => {
  const planned = () => edits.flatMap((change) => change.plan(queryClient))
  const touched = [
    ...new Map(planned().map(({ queryKey }) => [hashKey(queryKey), queryKey])).values(),
  ]
  await Promise.all(touched.map((queryKey) => queryClient.cancelQueries({ queryKey, exact: true })))
  const snapshot = touched.map(
    (queryKey) => [queryKey, queryClient.getQueryData(queryKey)] as const,
  )
  // Planned again: a fetch called off has put back what it held before.
  planned().forEach(({ write }) => write())
  return snapshot
}

/**
 * Makes `edits` at once, for a change that is this device's own to say, as the spot its player
 * is at: no fetch is called off and nothing is kept to put back, since no answer refuses it.
 */
export const writeEdits = ({ queryClient, edits }: ApplyEditsProps): void =>
  edits.flatMap((change) => change.plan(queryClient)).forEach(({ write }) => write())

type AttemptProps<TVariables> = {
  variables: TVariables
  onRefused: (error: Error) => void
}

type UseOptimisticMutationProps<TVariables> = {
  mutationKey: MutationKey
  mutationFn: (variables: TVariables) => Promise<unknown>
  edits: (variables: TVariables) => readonly Edit[]
  settle: () => Promise<unknown>
}

/**
 * A change shown before the server answers: `edits` patch the cache at
 * once, and a refusal puts it back. Changes with the same key go to the
 * server one at a time, in the order they were made, so their answers
 * cannot cross; once the last of them settles, `settle` reads again what
 * they touched. `failure` is why the server refused one, until the next
 * change is made.
 */
export const useOptimisticMutation = <TVariables>({
  mutationKey,
  mutationFn,
  edits,
  settle,
}: UseOptimisticMutationProps<TVariables>) => {
  const queryClient = useQueryClient()
  const [failure, setFailure] = useState<Error | null>(null)
  /**
   * The change asking is still counted while its own callbacks run, and a
   * change waiting its turn counts too.
   */
  const isLast = (): boolean => queryClient.isMutating({ mutationKey }) <= 1
  const mutation = useMutation({
    mutationKey,
    scope: { id: hashKey(mutationKey) },
    mutationFn,
    onMutate: (variables: TVariables) => applyEdits({ queryClient, edits: edits(variables) }),
    /**
     * A change still waiting its turn was made over this one, so only the
     * last puts the cache back; the reading again after it settles the rest.
     */
    onError: (error, _variables, snapshot) => {
      setFailure(error)
      if (!snapshot || !isLast()) return
      snapshot.forEach(([queryKey, data]) => queryClient.setQueryData(queryKey, data))
    },
    onSettled: () => (isLast() ? settle() : undefined),
  })
  return {
    mutate: (variables: TVariables) => {
      setFailure(null)
      mutation.mutate(variables)
    },
    /**
     * As `mutate`, for a caller that may be gone by the time the server
     * answers (a dialog that closes at once): `onRefused` still hears why.
     */
    attempt: ({ variables, onRefused }: AttemptProps<TVariables>) => {
      setFailure(null)
      mutation
        .mutateAsync(variables)
        .catch((error: unknown) => error instanceof Error && onRefused(error))
    },
    // As `mutate`, for a caller that waits on the answer: it rejects with why the server refused.
    mutateAsync: (variables: TVariables) => {
      setFailure(null)
      return mutation.mutateAsync(variables)
    },
    isPending: mutation.isPending,
    failure,
  }
}
