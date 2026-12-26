/**
 * The query layer alone: every server read's key and options, and the client that caches them,
 * with no router, store or DOM, for a host that installs none of them (Raven on Vega).
 */
export { bingeStateQuery } from '@/query/accountQueries'
export { heldTitlesOptions } from '@/query/heldTitles'
export { LISTING_GC_MS, createQueryClient } from '@/query/queryClient'
export { HISTORY_SHOWS, ravenQueriesFor } from '@/query/ravenQueries'
export type { HistoryShow, RavenQueries } from '@/query/ravenQueries'
