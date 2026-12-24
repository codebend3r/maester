import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  type Hero,
  type HeroCuration,
  type HeroEntry,
  type Library,
  heroPicksOf,
} from '@raven/core'
import { BUTTON_TONES, Button, FactParts, classNames, useToasts } from '@raven/ui'
import {
  type HeroLineupChange,
  afterHeroCurated,
  heroCurationEdits,
  mutationKeys,
  useOptimisticMutation,
  useSearch,
} from '@raven/ui/headless'
import { useId } from 'react'
import { BackButton, HOME } from '@/components/BackButton/BackButton'
import { ForManagers } from '@/components/NotAuthorized/NotAuthorized'
import { PageTitle } from '@/components/PageTitle/PageTitle'
import { SearchField } from '@/components/SearchField/SearchField'
import { SectionHeading } from '@/components/SectionHeading/SectionHeading'
import { api } from '@/lib/api'
import { heroCandidatesQuery, heroCurationQuery, librariesQuery, ravenQueries } from '@/lib/queries'
import { useSearchPopover } from '@/lib/useSearchPopover'
import { CURATE_COPY } from '@/pages/CuratePage/copy'
import {
  type LineupRow,
  addEntry,
  holdsTitle,
  isInLineup,
  moveEntry,
  removeEntry,
  rowOf,
} from '@/pages/CuratePage/lineup'
import styles from '@/pages/CuratePage/CuratePage.module.scss'
import { FEATURED_SHAPES, type FeaturedShape, featuredOf } from '@/pages/HomePage/featured'
import { HomeHero } from '@/pages/HomePage/HomeHero'
import { Alert } from '@/components/Alert/Alert'

// The class each picture's shape adds to a row's thumbnail.
const THUMB_SHAPES = {
  [FEATURED_SHAPES.poster]: undefined,
  [FEATURED_SHAPES.square]: styles.square,
} as const satisfies Record<FeaturedShape, string | undefined>

type ThumbProps = { row: LineupRow }

// A row's poster or cover, or a blank of its shape where it has none.
const Thumb = ({ row }: ThumbProps) => {
  const classes = classNames([styles.thumb, THUMB_SHAPES[row.shape]])
  return row.picture === null ? (
    <span className={classes} aria-hidden="true" />
  ) : (
    <img className={classes} src={row.picture} alt="" loading="lazy" decoding="async" />
  )
}

type RowWordsProps = { row: LineupRow }

const RowWords = ({ row }: RowWordsProps) => (
  <span className={styles.words}>
    <span className={styles.rowTitle}>{row.title}</span>
    <span className={styles.detail}>{row.detail}</span>
    {row.chips.length > 0 && (
      <span className={styles.chips}>
        <FactParts parts={row.chips} />
      </span>
    )}
  </span>
)

// Saves a new lineup: shown at once, and put back with a toast if the server refuses it.
const useLineupChange = (): ((entries: Hero) => void) => {
  const queryClient = useQueryClient()
  const showNotice = useToasts((state) => state.show)
  const update = useOptimisticMutation<HeroLineupChange>({
    mutationKey: mutationKeys.heroCuration,
    mutationFn: ({ entries }) => api.setHeroCuration({ picks: heroPicksOf(entries) }),
    edits: ({ entries }) => heroCurationEdits({ queries: ravenQueries, entries }),
    settle: () => afterHeroCurated(queryClient),
  })
  return (entries) =>
    update.attempt({ variables: { entries }, onRefused: (error) => showNotice(error.message) })
}

type CandidateProps = {
  entry: HeroEntry
  row: LineupRow
  curation: HeroCuration
  onShowcase: (entry: HeroEntry) => void
}

/**
 * A title a search found, in one of its qualities, with Showcase, or why it
 * can not be: it is in already, or the hero is full. A movie in the hero in
 * another quality is never held back, since Showcase swaps it for this one.
 */
const Candidate = ({ entry, row, curation, onShowcase }: CandidateProps) => {
  const isIn = isInLineup({ entries: curation.entries, entry })
  const isFull =
    !holdsTitle({ entries: curation.entries, entry }) && curation.entries.length >= curation.limit
  const label = isIn ? CURATE_COPY.inHero : CURATE_COPY.showcase
  return (
    <li className={styles.candidate}>
      <Thumb row={row} />
      <RowWords row={row} />
      <Button
        tone={isIn ? BUTTON_TONES.ghost : BUTTON_TONES.primary}
        icon={isIn ? 'check' : 'plus'}
        className={styles.rowAction}
        disabled={isIn || isFull}
        title={isFull ? CURATE_COPY.full : undefined}
        aria-label={isIn ? undefined : CURATE_COPY.showcaseTitle(row)}
        onClick={() => onShowcase(entry)}
      >
        {isFull ? CURATE_COPY.full : label}
      </Button>
    </li>
  )
}

type CandidateSearchProps = {
  libraries: readonly Library[]
  curation: HeroCuration
  onShowcase: (entry: HeroEntry) => void
}

/**
 * The search for titles to add: movies, shows and albums the hero can lay
 * out, by title, a movie or a show once for each library and quality it is held in. What it finds
 * lies over the page under the field (`useSearchPopover`), so the lineup
 * never moves.
 */
const CandidateSearch = ({ libraries, curation, onShowcase }: CandidateSearchProps) => {
  const headingId = useId()
  const search = useSearch()
  const { box, isOpen, onFocus, onBlur, onKeyDown } = useSearchPopover({ search })
  const found = useQuery(heroCandidatesQuery(search.query))
  const entries = found.data ?? []
  const isAnswered = found.isSuccess && !found.isPlaceholderData
  return (
    <section className={styles.search} aria-labelledby={headingId}>
      <h2 id={headingId} className={styles.subheading}>
        {CURATE_COPY.searchHeading}
      </h2>
      <search ref={box} className={styles.finder} onFocus={onFocus} onBlur={onBlur}>
        <SearchField
          search={search}
          className={styles.field}
          aria-label={CURATE_COPY.searchLabel}
          placeholder={CURATE_COPY.searchPlaceholder}
          onKeyDown={onKeyDown}
        />
        {isOpen && (
          <div className={styles.results}>
            {found.isFetching && entries.length === 0 && (
              <p className={styles.note}>{CURATE_COPY.searching}</p>
            )}
            {found.isError && (
              <Alert className={styles.note}>
                {CURATE_COPY.searchFailed}
                {found.error.message}
              </Alert>
            )}
            {isAnswered && entries.length === 0 && (
              <p className={styles.note}>{CURATE_COPY.noMatches(search.query)}</p>
            )}
            {entries.length > 0 && (
              <ul
                className={styles.rows}
                aria-label={CURATE_COPY.results(search.query)}
                aria-busy={found.isFetching}
              >
                {entries.map((entry) => {
                  const row = rowOf({ entry, libraries })
                  return (
                    <Candidate
                      key={row.key}
                      entry={entry}
                      row={row}
                      curation={curation}
                      onShowcase={onShowcase}
                    />
                  )
                })}
              </ul>
            )}
          </div>
        )}
      </search>
    </section>
  )
}

type LineupItemProps = {
  row: LineupRow
  place: number
  count: number
  onMove: (to: number) => void
  onRemove: () => void
}

// One title of the lineup: its place, Up and Down to move it a place, and Remove.
const LineupItem = ({ row, place, count, onMove, onRemove }: LineupItemProps) => (
  <li className={styles.item}>
    <span className={styles.place} aria-hidden="true">
      {place + 1}
    </span>
    <Thumb row={row} />
    <RowWords row={row} />
    <span className={styles.moves}>
      <Button
        tone={BUTTON_TONES.ghost}
        icon="up"
        disabled={place === 0}
        aria-label={CURATE_COPY.moveUp(row.title)}
        title={CURATE_COPY.up}
        onClick={() => onMove(place - 1)}
      />
      <Button
        tone={BUTTON_TONES.ghost}
        icon="down"
        disabled={place === count - 1}
        aria-label={CURATE_COPY.moveDown(row.title)}
        title={CURATE_COPY.down}
        onClick={() => onMove(place + 1)}
      />
      <Button
        tone={BUTTON_TONES.ghost}
        icon="trash"
        aria-label={CURATE_COPY.removeTitle(row.title)}
        title={CURATE_COPY.remove}
        onClick={onRemove}
      />
    </span>
  </li>
)

type LineupProps = {
  libraries: readonly Library[]
  curation: HeroCuration
  onChange: (entries: Hero) => void
}

/**
 * The hero's titles in their order. While nothing is curated they are the
 * newest releases, and the first change makes them the admin's own, the rest
 * kept as they stand.
 */
const Lineup = ({ libraries, curation, onChange }: LineupProps) => {
  const headingId = useId()
  const { entries, isCurated, limit } = curation
  const status = { count: entries.length, limit }
  return (
    <section className={styles.lineup} aria-labelledby={headingId}>
      <SectionHeading
        id={headingId}
        aside={
          isCurated && (
            <Button tone={BUTTON_TONES.ghost} icon="reset" onClick={() => onChange([])}>
              {CURATE_COPY.reset}
            </Button>
          )
        }
      >
        {CURATE_COPY.lineupHeading}
      </SectionHeading>
      <p className={styles.status}>
        {isCurated ? CURATE_COPY.curatedStatus(status) : CURATE_COPY.defaultStatus(status)}
      </p>
      {!isCurated && <p className={styles.note}>{CURATE_COPY.defaultNote}</p>}
      {entries.length === 0 && <p className={styles.note}>{CURATE_COPY.empty}</p>}
      {entries.length > 0 && (
        <ol className={styles.rows} aria-labelledby={headingId}>
          {entries.map((entry, index) => {
            const row = rowOf({ entry, libraries })
            return (
              <LineupItem
                key={row.key}
                row={row}
                place={index}
                count={entries.length}
                onMove={(to) => onChange(moveEntry({ entries, from: index, to }))}
                onRemove={() => onChange(removeEntry({ entries, index }))}
              />
            )
          })}
        </ol>
      )}
    </section>
  )
}

type PreviewProps = { libraries: readonly Library[]; entries: Hero }

// The hero itself, as Home shows it with this lineup.
const Preview = ({ libraries, entries }: PreviewProps) => {
  const headingId = useId()
  const featured = featuredOf({ hero: entries, libraries })
  return (
    featured.length > 0 && (
      <section className={styles.preview} aria-labelledby={headingId}>
        <SectionHeading id={headingId}>{CURATE_COPY.previewHeading}</SectionHeading>
        <HomeHero featured={featured} />
      </section>
    )
  )
}

type CurationBodyProps = { libraries: readonly Library[]; curation: HeroCuration }

const CurationBody = ({ libraries, curation }: CurationBodyProps) => {
  const change = useLineupChange()
  return (
    <>
      <CandidateSearch
        libraries={libraries}
        curation={curation}
        onShowcase={(entry) => change(addEntry({ entries: curation.entries, entry }))}
      />
      <Lineup libraries={libraries} curation={curation} onChange={change} />
      <Preview libraries={libraries} entries={curation.entries} />
    </>
  )
}

// The page for whoever may manage: the search, the lineup and the preview, once the lineup is read.
const Curation = () => {
  const titleId = useId()
  const curation = useQuery(heroCurationQuery)
  const libraries = useQuery(librariesQuery)
  return (
    <section className={styles.page} aria-labelledby={titleId}>
      <header className={styles.header}>
        <BackButton fallback={HOME} className={styles.back} />
        <hgroup className={styles.heading}>
          <PageTitle id={titleId} icon="pin">
            {CURATE_COPY.title}
          </PageTitle>
          <p className={styles.intro}>{CURATE_COPY.intro}</p>
        </hgroup>
      </header>
      {curation.isPending && (
        <p className={styles.note} aria-busy="true">
          {CURATE_COPY.reading}
        </p>
      )}
      {curation.isError && (
        <Alert className={styles.note}>
          {CURATE_COPY.readFailed}
          {curation.error.message}
        </Alert>
      )}
      {curation.isSuccess && (
        <CurationBody libraries={libraries.data ?? []} curation={curation.data} />
      )}
    </section>
  )
}

/**
 * `/curate`: what Home's hero shows, in what order, for the admin. A search
 * finds movies, TV shows and albums to showcase; the lineup moves, removes
 * and goes back to the newest releases; the preview is the hero itself.
 * Anyone else is told they are not authorized, and the server is asked nothing.
 */
export const CuratePage = () => (
  <ForManagers>
    <Curation />
  </ForManagers>
)
