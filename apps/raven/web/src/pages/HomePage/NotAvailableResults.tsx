import { missingTitlesOf, requestKeyOf } from '@raven/core'
import { useQuery } from '@tanstack/react-query'
import { useId } from 'react'
import { SectionHeading } from '@/components/SectionHeading/SectionHeading'
import { POSTER_SIZES } from '@/lib/posters'
import { upcomingSearchQuery } from '@/lib/queries'
import { UpcomingCard } from '@/pages/ComingSoonPage/UpcomingCard'
import { HOME_COPY } from '@/pages/HomePage/copy'
import frames from '@/pages/HomePage/HomeFrames.module.scss'
import styles from '@/pages/HomePage/HomePage.module.scss'

type NotAvailableResultsProps = { query: string }

/**
 * Under what a search from home found in the libraries: the movies and shows
 * none of them holds, each opening its Coming soon page, where it is
 * requested, with a button that puts it in the viewer's request cart. Its
 * search is its own, so it shows as it answers, whenever the libraries' does.
 * It sits last and draws nothing until it has a title, so its arrival moves
 * nothing above it; with no TMDB to ask it never shows.
 */
export const NotAvailableResults = ({ query }: NotAvailableResultsProps) => {
  const headingId = useId()
  const found = useQuery(upcomingSearchQuery(query))
  const titles = missingTitlesOf(found.data?.titles ?? [])
  return (
    titles.length > 0 && (
      <section className={frames.section} aria-labelledby={headingId} aria-busy={found.isFetching}>
        <SectionHeading id={headingId}>{HOME_COPY.notAvailable}</SectionHeading>
        <p className={styles.message}>{HOME_COPY.notAvailableHint}</p>
        <ul className={frames.row}>
          {titles.map((title) => (
            <UpcomingCard
              key={requestKeyOf(title)}
              title={title}
              isKindShown
              sizes={POSTER_SIZES.row}
            />
          ))}
        </ul>
      </section>
    )
  )
}
