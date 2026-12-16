import { REQUESTS_COPY, type ReleaseState, localDayOf, releaseOf } from '@raven/core'
import { useState } from 'react'
import styles from '@/pages/ComingSoonPage/ReleaseDate.module.scss'

type ReleaseLabelProps = { state: ReleaseState }

// The word before a day, in the colour of whether that day has come; the legend over the posters says it the same way.
export const ReleaseLabel = ({ state }: ReleaseLabelProps) => (
  <span className={styles.label} data-release={state}>
    {REQUESTS_COPY.release[state]}
  </span>
)

type ReleaseDateProps = {
  // `YYYY-MM-DD`, or null while TMDB has no day or the title's details are still read.
  released: string | null
  // Whether the day is still being read, so nothing says it is unannounced yet.
  isReading?: boolean
  className?: string
}

/**
 * The day a title comes out, set apart from every other day beside it: a
 * word saying whether it has come, then the day itself in the page's own
 * ink. A title TMDB has no day for says so; one still being read says nothing.
 */
export const ReleaseDate = ({ released, isReading = false, className }: ReleaseDateProps) => {
  const [today] = useState(() => localDayOf(new Date()))
  const release = releaseOf({ released, today })
  return (
    <span className={[styles.release, className].filter(Boolean).join(' ')}>
      {release !== null && (
        <>
          <ReleaseLabel state={release.state} />{' '}
          <time className={styles.day} dateTime={release.date}>
            {release.day}
          </time>
        </>
      )}
      {release === null && !isReading && REQUESTS_COPY.release.unannounced}
    </span>
  )
}
