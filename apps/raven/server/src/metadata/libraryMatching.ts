import type { LibraryKind, MATCH_SOURCES } from '@raven/core'
import type { LibraryRecord } from '@/libraries/librariesRepository'

// Where a library's files are matched: TMDB or MusicBrainz.
export type MatchSource = (typeof MATCH_SOURCES)[keyof typeof MATCH_SOURCES]

export type LibraryMatchingRetryProps = { libraryId: number; kind: LibraryKind | undefined }

/**
 * What a source does with a library: readies its files for the pass on boot,
 * asks again about what it left unmatched (how many it queued), and matches
 * it, saying whether the source stopped the pass.
 */
export type LibraryMatching = {
  prepare: (library: LibraryRecord) => void
  retry: (props: LibraryMatchingRetryProps) => number
  match: (library: LibraryRecord) => Promise<boolean>
}
