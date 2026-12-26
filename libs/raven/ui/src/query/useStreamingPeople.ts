import { useQuery } from '@tanstack/react-query'
import type { RavenQueries } from '@/query/ravenQueries'

type UseStreamingPeopleProps = {
  queries: Pick<RavenQueries, 'streamingPeopleQuery'>
  // Whether the viewer may ask who is streaming: the owner, with the server in reach.
  canAsk: boolean
  /**
   * Whether the viewer has in front of them what shows the number. While they have not, nothing
   * is asked and the last number stays, for a TV's pill the remote comes back to.
   */
  isInFront?: boolean
}

/**
 * How many people are streaming right now, for the indicator and the badge on
 * Streams. Whoever may not ask never does and reads none, whatever an earlier
 * answer left in the cache, and so does a page nobody has in front of them:
 * a poll waits while its page is hidden.
 */
export const useStreamingPeople = ({
  queries,
  canAsk,
  isInFront = true,
}: UseStreamingPeopleProps): number => {
  const people = useQuery({ ...queries.streamingPeopleQuery, enabled: canAsk && isInFront })
  return canAsk ? (people.data ?? 0) : 0
}
