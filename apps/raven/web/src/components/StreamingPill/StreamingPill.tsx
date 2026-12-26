import { STREAMING_COPY } from '@raven/core'
import { Link } from 'react-router-dom'
import styles from '@/components/StreamingPill/StreamingPill.module.scss'
import { APP_PATHS } from '@/lib/appPaths'
import { usePeopleStreaming } from '@/lib/usePeopleStreaming'

type StreamingPillFaceProps = { people: number }

// The pill for a number of people, which opens Streams.
export const StreamingPillFace = ({ people }: StreamingPillFaceProps) => (
  <Link
    to={APP_PATHS.streams}
    className={styles.pill}
    aria-label={STREAMING_COPY.openStreams(people)}
  >
    <span className={styles.dot} />
    <span className={styles.words}>{STREAMING_COPY.streaming(people)}</span>
    <span className={styles.number}>{people}</span>
  </Link>
)

/**
 * How many people are streaming right now, in the corner of every page, for
 * whoever may manage and only while someone is; it opens Streams. Where the
 * bar is short of room it keeps the dot and the number.
 */
export const StreamingPill = () => {
  const people = usePeopleStreaming()
  return people > 0 && <StreamingPillFace people={people} />
}
