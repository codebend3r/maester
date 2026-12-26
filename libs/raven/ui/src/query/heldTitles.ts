import { type HeldTitles, type TitleHolding, type TitleRequestAsk, requestKeyOf } from '@raven/core'
import { queryOptions } from '@tanstack/react-query'
import type { RavenQueries } from '@/query/ravenQueries'

// A title's holding as it is read for its card: whether its downloader holds it, under the title's own key.
type HeldRead = { key: string; isHeld: boolean }

type HeldReads = readonly { data: HeldRead | undefined }[]

// The keys of the titles whose downloader holds them, from each holding read's own answer.
const heldOf = (reads: HeldReads): HeldTitles =>
  new Set(reads.flatMap(({ data }) => (data !== undefined && data.isHeld ? [data.key] : [])))

type HeldTitlesOptionsProps = {
  queries: Pick<RavenQueries, 'requestHoldingQuery'>
  titles: readonly TitleRequestAsk[]
}

/**
 * What `useQueries` takes to say which of `titles` a downloader holds: each title's holding read
 * once, so a title its downloader took on wears the requested check though nobody asked through
 * Raven. Options and no hook, so Raven on Vega reads them with its own copy of TanStack Query.
 */
export const heldTitlesOptions = ({ queries, titles }: HeldTitlesOptionsProps) => ({
  queries: titles.map((title) =>
    queryOptions({
      ...queries.requestHoldingQuery(title),
      refetchInterval: false,
      select: (holding: TitleHolding): HeldRead => ({
        key: requestKeyOf(title),
        isHeld: holding.status !== null,
      }),
    }),
  ),
  combine: heldOf,
})
