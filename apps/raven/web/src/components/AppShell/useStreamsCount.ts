import { STREAMING_COPY } from '@raven/core'
import { usePeopleStreaming } from '@/lib/usePeopleStreaming'

type StreamsCount = {
  // How many people are streaming: 0 for whoever may not ask.
  count: number
  // The same in words, for what wears the count to add to its name; none at 0.
  note: string | undefined
}

// What an entry that leads to Streams wears.
export const useStreamsCount = (): StreamsCount => {
  const count = usePeopleStreaming()
  return { count, note: count > 0 ? STREAMING_COPY.people(count) : undefined }
}
