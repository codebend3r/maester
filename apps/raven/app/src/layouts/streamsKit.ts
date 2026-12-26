import type { StreamCard } from '@raven/core'
import type { ReactNode } from 'react'

import type { Picture } from '@/queries/cards'

// One stream as the layouts draw it: core's card with what it plays by its picture.
export type ShownStream = StreamCard & { picture: Picture | null }

// Why the server would not stop a stream, and which.
export type StopFailure = { id: string; message: string }

export type StreamsLayoutProps = {
  streams: readonly ShownStream[]
  // How many people are streaming, in words, under the heading; null while nobody is.
  line: string | null
  // The words in place of the streams while there are none to show.
  notice: string | null
  onStop: (id: string) => void
  // The stream being stopped, until the server answers.
  stopping: string | null
  failure: StopFailure | null
  onBack: () => void
}

// The Streams page, which each platform lays out and drives its own way.
export type StreamsKit = { StreamsLayout: (props: StreamsLayoutProps) => ReactNode }

type NextStreamOfProps = {
  // The streams before the one the remote was on ended, and those there now, by id.
  was: readonly string[]
  now: readonly string[]
  lost: string
}

/**
 * The stream whose Stop takes the remote once the one it was on, `lost`, has ended: the next
 * still there, which moves into its place, else the last before it, else the first of whatever
 * has started since; null when none is left.
 */
export const nextStreamOf = ({ was, now, lost }: NextStreamOfProps): string | null => {
  const place = was.indexOf(lost)
  const isStill = (id: string): boolean => now.includes(id)
  return (
    was.slice(place + 1).find(isStill) ??
    was.slice(0, Math.max(place, 0)).findLast(isStill) ??
    now.at(0) ??
    null
  )
}
