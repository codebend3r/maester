import {
  type FilmographyEntry,
  TIMELINE_COPY,
  TIMELINE_LANES,
  type TimelineJob,
  type TimelineTitle,
  timelineDecadesOf,
  timelineLegendOf,
  timelineLineOf,
  timelineTitlesOf,
} from '@raven/core'
import { classNames } from '@raven/ui'
import { type ComponentType, useId, useMemo } from 'react'
import { POSTER_SIZES } from '@/lib/posters'
import { useMediaQuery } from '@/lib/useMediaQuery'
import { EntryMark, EntryPoster, EntryTitle } from '@/pages/PersonPage/FilmographyEntryParts'
import entryStyles from '@/pages/PersonPage/FilmographyEntry.module.scss'
import styles from '@/pages/PersonPage/PersonTimeline.module.scss'

// A screen with no room for a line across it, which lists the career down the page instead.
const NARROW_SCREEN = '(max-width: 48rem)'

type TitlesProps = { titles: readonly TimelineTitle[] }

type TitleProps = { title: TimelineTitle }

// A film on its side of the line: its poster, its name and what they did on it.
const LineFilm = ({ title }: TitleProps) => {
  const isBelow = title.lane === TIMELINE_LANES.screen
  return (
    <div className={classNames([entryStyles.film, styles.film])}>
      <EntryPoster entry={title.entry} sizes={POSTER_SIZES.cover} />
      <EntryTitle entry={title.entry} />
      {title.behind !== null && <span className={styles.fact}>{title.behind}</span>}
      {isBelow && title.part !== null && <span className={styles.fact}>{title.part}</span>}
      <EntryMark entry={title.entry} />
    </div>
  )
}

/**
 * A career along a line of years, the oldest first, which carries on under itself where it runs
 * out of width, so nothing scrolls sideways. What they directed stands above the line and what
 * they acted in below it; a film that is both has its poster above and who they played below.
 */
const TimelineLine = ({ titles }: TitlesProps) => {
  const legend = timelineLegendOf(titles)
  return (
    <>
      {legend !== null && <p className={styles.legend}>{legend}</p>}
      <ol className={styles.line} aria-label={TIMELINE_COPY.label}>
        {timelineLineOf(titles).map((title) => {
          const isBelow = title.lane === TIMELINE_LANES.screen
          return (
            <li key={title.key} className={styles.column}>
              <div className={styles.above}>{!isBelow && <LineFilm title={title} />}</div>
              <span className={styles.when}>{title.when}</span>
              <div className={styles.below}>
                {isBelow && <LineFilm title={title} />}
                {title.plate !== null && <span className={styles.plate}>{title.plate}</span>}
              </div>
            </li>
          )
        })}
      </ol>
    </>
  )
}

type JobsProps = { jobs: readonly TimelineJob[] }

// What they did on a film, a chip each, the directing one filled.
const Jobs = ({ jobs }: JobsProps) => (
  <span className={styles.jobs}>
    {jobs.map(({ department, word, isLead }) => (
      <span key={department} className={classNames([styles.job, isLead && styles.lead])}>
        {word}
      </span>
    ))}
  </span>
)

const TimelineRow = ({ title }: TitleProps) => (
  <li className={classNames([entryStyles.film, styles.row])}>
    <span className={styles.year}>{title.when}</span>
    <span className={styles.thumb}>
      <EntryPoster entry={title.entry} sizes={POSTER_SIZES.timeline} />
    </span>
    <div className={styles.words}>
      <EntryTitle entry={title.entry} />
      {title.jobs.length > 0 && <Jobs jobs={title.jobs} />}
      {title.note !== null && <span className={styles.fact}>{title.note}</span>}
      <EntryMark entry={title.entry} />
    </div>
  </li>
)

// A career down the page, the newest first, under a heading for each decade.
const TimelineList = ({ titles }: TitlesProps) => {
  const id = useId()
  return (
    <div className={styles.decades}>
      {timelineDecadesOf(titles).map(({ name, titles: within }) => (
        <section key={name} className={styles.decade} aria-labelledby={`${id}-${name}`}>
          <h3 id={`${id}-${name}`} className={styles.decadeName}>
            {name}
          </h3>
          <ol className={styles.rows}>
            {within.map((title) => (
              <TimelineRow key={title.key} title={title} />
            ))}
          </ol>
        </section>
      ))}
    </div>
  )
}

const TIMELINE_SHAPES = { line: 'line', list: 'list' } as const

type TimelineShape = (typeof TIMELINE_SHAPES)[keyof typeof TIMELINE_SHAPES]

const TIMELINE_VIEWS = {
  [TIMELINE_SHAPES.line]: TimelineLine,
  [TIMELINE_SHAPES.list]: TimelineList,
} as const satisfies Record<TimelineShape, ComponentType<TitlesProps>>

type PersonTimelineProps = { entries: readonly FilmographyEntry[] }

// Everything they have done in the order they did it, each title once with every job they had on it.
export const PersonTimeline = ({ entries }: PersonTimelineProps) => {
  const isNarrow = useMediaQuery(NARROW_SCREEN)
  const titles = useMemo(() => timelineTitlesOf(entries), [entries])
  const Timeline = TIMELINE_VIEWS[isNarrow ? TIMELINE_SHAPES.list : TIMELINE_SHAPES.line]
  return <Timeline titles={titles} />
}
