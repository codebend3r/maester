import { type FilmographyEntry, filmLineOf, requestKeyOf } from '@raven/core'
import { classNames } from '@raven/ui'
import { memo } from 'react'
import { Bone } from '@/components/Skeleton/Skeleton'
import { COMMON_COPY } from '@/lib/copy'
import { POSTER_SIZES } from '@/lib/posters'
import { EntryMark, EntryPoster, EntryTitle } from '@/pages/PersonPage/FilmographyEntryParts'
import entryStyles from '@/pages/PersonPage/FilmographyEntry.module.scss'
import styles from '@/pages/PersonPage/FilmographyGrid.module.scss'
import { PERSON_COPY } from '@/pages/PersonPage/copy'

/**
 * The most episodes of a show any one of their parts covers, or null where
 * TMDB counts none; its 0 is no count either. The most rather than the sum,
 * as two parts in a show can share an episode.
 */
const episodesOf = (entry: FilmographyEntry): number | null =>
  entry.credits.reduce<number | null>(
    (most, credit) =>
      credit.episodes == null || credit.episodes === 0
        ? most
        : Math.max(most ?? credit.episodes, credit.episodes),
    null,
  )

// What a film says under its name: its year, their parts in it and how many episodes they cover.
const factsOf = (entry: FilmographyEntry): string => {
  const episodes = episodesOf(entry)
  return [filmLineOf(entry), ...(episodes === null ? [] : [COMMON_COPY.episodes(episodes)])].join(
    COMMON_COPY.separator,
  )
}

type FilmProps = { entry: FilmographyEntry }

const Film = ({ entry }: FilmProps) => (
  <li className={classNames([entryStyles.film, styles.film])}>
    <EntryPoster entry={entry} sizes={POSTER_SIZES.grid} />
    <span className={styles.words}>
      <EntryTitle entry={entry} />
      <span className={styles.facts}>{factsOf(entry)}</span>
      <EntryMark entry={entry} />
    </span>
  </li>
)

type FilmographyGridProps = { entries: readonly FilmographyEntry[] }

/**
 * The titles a tab lists, as posters. Memoized, so typing in the search draws them again only
 * once the query it asks for changes.
 */
export const FilmographyGrid = memo(function FilmographyGrid({ entries }: FilmographyGridProps) {
  return (
    <ul className={styles.grid} aria-label={PERSON_COPY.films}>
      {entries.map((entry) => (
        <Film key={requestKeyOf(entry)} entry={entry} />
      ))}
    </ul>
  )
})

// A filmography on its way: a poster's stand-in and two lines apiece.
export const FilmographyBones = () => (
  <ul className={styles.grid}>
    {Array.from({ length: 10 }, (_, index) => (
      <li key={index} className={styles.film}>
        <span className={styles.boneFrame}>
          <Bone shape="fill" />
        </span>
        <Bone shape="text" width="most" />
        <Bone shape="small" />
      </li>
    ))}
  </ul>
)
