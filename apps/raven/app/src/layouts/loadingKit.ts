import type { ReactNode } from 'react'

export type LoadingProps = {
  /** What is loading, said aloud: the screen shows the mark and the spinner, not the words. */
  label: string
  /** The way back while it loads, under the thumb; a TV's remote has its own. */
  onBack?: () => void
  /** Home's own loading, which draws no way Home. */
  isHome?: boolean
}

/** The screen a page shows while it loads, each platform at its own scale. */
export type LoadingKit = { Loading: (props: LoadingProps) => ReactNode }

/** What stands in place of a page's cards or results: the loading mark while they are read, else a line of words. */
const NOTICE_KINDS = { loading: 'loading', words: 'words' } as const

export type PageNotice =
  | { kind: typeof NOTICE_KINDS.loading; label: string }
  | { kind: typeof NOTICE_KINDS.words; text: string }

/** The cards or results are on their way: the mark, said aloud as `label`. */
export const loadingNotice = (label: string): PageNotice => ({ kind: NOTICE_KINDS.loading, label })

/** A line of words in place of the cards or results: a failure, or that there are none. */
export const wordsNotice = (text: string): PageNotice => ({ kind: NOTICE_KINDS.words, text })

/** What the loading mark says aloud, or null when the notice is words or there is none. */
export const loadingLabelOf = (notice: PageNotice | null): string | null => {
  if (notice === null || notice.kind !== NOTICE_KINDS.loading) return null
  return notice.label
}

/** The notice's words, or null when it is the loading mark or there is none. */
export const noticeWordsOf = (notice: PageNotice | null): string | null => {
  if (notice === null || notice.kind !== NOTICE_KINDS.words) return null
  return notice.text
}

/** The screen-centred mark a page lays over itself while its cards load, each platform at its own scale. */
export type LoadingLayerProps = { label: string }
