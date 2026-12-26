import { MEDIA_SORTS, type MediaSort } from '@raven/core'
import { shuffle } from '@/media/shuffle'

// SQLite reads a negative LIMIT as none.
const NO_LIMIT = -1

// A slice of the listing the SQL is asked for: how many rows, from where.
type Window = { limit: number; offset: number }

type PageRowsProps<Row> = {
  sort: MediaSort
  seed: number
  offset: number
  // Undefined takes every row from `offset` on.
  limit: number | undefined
  // The listing's rows in its order, `limit` of them from `offset`.
  read: (window: Window) => Row[]
}

/**
 * The rows of a page, in the listing's order: sliced in SQL, or for a random
 * order every row read and dealt with its seed, as the whole listing deals
 * them, then its slice cut.
 */
export const pageRows = <Row>({ sort, seed, offset, limit, read }: PageRowsProps<Row>): Row[] => {
  if (sort !== MEDIA_SORTS.random) return read({ limit: limit ?? NO_LIMIT, offset })
  const dealt = shuffle({ items: read({ limit: NO_LIMIT, offset: 0 }), seed })
  return dealt.slice(offset, limit === undefined ? undefined : offset + limit)
}
