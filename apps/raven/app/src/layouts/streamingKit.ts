import { STREAMING_COPY } from '@raven/core'

type StreamsLabelOfProps = { label: string; people: number }

// What an entry wearing the badge is called aloud: "Streams, 3 people streaming", or its name alone while nobody is.
export const streamsLabelOf = ({ label, people }: StreamsLabelOfProps): string =>
  people > 0 ? `${label}, ${STREAMING_COPY.people(people)}` : label
