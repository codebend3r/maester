import {
  type MediaSort,
  type RatingSource,
  type ShowEntry,
  WATCHED_STATES,
  episodeCode,
  showEntryKey,
  showSortFact,
  showYears,
  sortTitle,
  watchedStateOf,
  watchPageOf,
  showPath,
} from '@raven/core'
import { type SortColumn, TABLE_SORT_DIRECTIONS } from '@/lib/tableSort'
import { CardLink } from '@/components/CardLink/CardLink'
import { Icon } from '@raven/ui'
import { RatingChip } from '@/components/RatingPanel/RatingPanel'
import { ItemPoster } from '@/components/PosterImage/PosterImage'
import { SelectCheckbox } from '@/components/SelectCheckbox/SelectCheckbox'
import { SortHeader } from '@/components/SortHeader/SortHeader'
import { WatchedCount } from '@/components/WatchedCount/WatchedCount'
import { POSTER_SIZES } from '@/lib/posters'
import { useTableSort } from '@/lib/useTableSort'
import { useSelectable } from '@/lib/useSelectable'
import { SHOW_CARD_COPY } from '@/components/ShowCard/copy'
import { SCORE_RING_SIZES, ScoreRing } from '@/components/ScoreRing/ScoreRing'
import styles from '@/components/ShowCard/ShowViews.module.scss'
import { COMMON_COPY } from '@/lib/copy'
import { RATING_COLUMNS, RatingCells, ratingSortColumns } from '@/lib/ratingColumns'
import { Bone } from '@/components/Skeleton/Skeleton'
import {
  type Slotted,
  type WaitingSlot,
  isWaitingSlot,
  readEntries,
  slotEntryKey,
  slotProps,
} from '@/lib/listingSlots'

type NextPlayProps = { title: string; next: NonNullable<ShowEntry['next']> }

// The play button a show's row carries: its first episode not yet watched.
const NextPlay = ({ title, next }: NextPlayProps) => {
  const code = next.item ? episodeCode(next.item) : null
  return (
    <CardLink
      to={watchPageOf(next.id)}
      state={{ media: next }}
      className={styles.play}
      aria-label={
        code ? SHOW_CARD_COPY.playEpisode({ title, code }) : SHOW_CARD_COPY.playShow(title)
      }
    >
      <Icon name="play" size={16} />
    </CardLink>
  )
}

type SmallPosterProps = { entry: ShowEntry; inRow?: boolean }

/**
 * A show's small poster, or its initial; a second way to the page, so out
 * of the tab order. A list's row shows it smaller than a tile.
 */
const SmallPoster = ({ entry, inRow = false }: SmallPosterProps) => (
  <CardLink
    to={showPath(entry.show.id)}
    className={inRow ? `${styles.frame} ${styles.rowFrame}` : styles.frame}
    tabIndex={-1}
    aria-hidden="true"
  >
    <ItemPoster item={entry.show} sizes={inRow ? POSTER_SIZES.list : POSTER_SIZES.showTile} />
    <ScoreRing ratings={entry.show.ratings} size={SCORE_RING_SIZES.small} />
  </CardLink>
)

// The columns besides the scores that the show table sorts by.
const FACT_COLUMNS = {
  title: 'title',
  years: 'years',
  episodes: 'episodes',
} as const

type Column = (typeof FACT_COLUMNS)[keyof typeof FACT_COLUMNS] | RatingSource

const COLUMNS: Record<Column, SortColumn<ShowEntry>> = {
  [FACT_COLUMNS.title]: {
    value: (entry) => sortTitle(entry.show.title),
    first: TABLE_SORT_DIRECTIONS.asc,
  },
  [FACT_COLUMNS.years]: { value: (entry) => entry.show.year, first: TABLE_SORT_DIRECTIONS.desc },
  [FACT_COLUMNS.episodes]: { value: (entry) => entry.episodes, first: TABLE_SORT_DIRECTIONS.desc },
  ...ratingSortColumns<ShowEntry>({ ratingsOf: (entry) => entry.show.ratings }),
}

type ShowRowProps = { entry: ShowEntry }

// One show as a table row, its small poster before its title.
const ShowRow = ({ entry }: ShowRowProps) => {
  const select = useSelectable({ key: showEntryKey(entry.show), title: entry.show.title })
  return (
    <tr data-entry={showEntryKey(entry.show)} {...select.rootProps}>
      <th scope="row" className={styles.titleHeader}>
        <div className={styles.titleCell}>
          <SelectCheckbox select={select} />
          <SmallPoster entry={entry} inRow />
          <CardLink
            to={showPath(entry.show.id)}
            className={styles.title}
            tabIndex={select.linkTabIndex}
          >
            {entry.show.title}
          </CardLink>
          <WatchedCount watched={entry.watchedEpisodes} total={entry.episodes} />
        </div>
      </th>
      <td className={`${styles.number} ${styles.spare}`}>
        {showYears({ year: entry.show.year, endedYear: entry.endedYear }) ?? ''}
      </td>
      <td className={`${styles.number} ${styles.spare}`}>{entry.episodes}</td>
      <RatingCells ratings={entry.show.ratings} className={`${styles.number} ${styles.roomy}`} />
      <td className={styles.playCell}>
        {!select.selecting && !!entry.next && (
          <NextPlay title={entry.show.title} next={entry.next} />
        )}
      </td>
    </tr>
  )
}

// The columns a row has beside its title and scores: years, episodes and the play button's.
const FACTS_SPAN = 3

type WaitingRowProps = { slot: WaitingSlot }

// A show's row on its way, across the table: its poster's place and a line for its title.
const WaitingRow = ({ slot }: WaitingRowProps) => (
  <tr {...slotProps(slot)}>
    <td colSpan={1 + FACTS_SPAN + RATING_COLUMNS.length}>
      <span className={styles.titleCell}>
        <span className={`${styles.frame} ${styles.rowFrame}`}>
          <Bone shape="fill" />
        </span>
        <span className={styles.title}>
          <Bone shape="text" width="half" />
        </span>
      </span>
      <span className="visually-hidden">{COMMON_COPY.loading}</span>
    </td>
  </tr>
)

type ShowListProps = {
  // The shows, or the places of those not read yet, which stand in as rows on their way.
  shows: readonly Slotted<ShowEntry>[]
  /**
   * Reads the rows not read yet, so a click on a column sorts every row;
   * until they come the rows read sort, the rest after them.
   */
  onSortAll?: () => void
}

// Every show as a row of facts: title, years, episodes on disk and each of its scores, every column sortable.
export const ShowList = ({ shows, onSortAll }: ShowListProps) => {
  const { sorted, active, toggle, ariaSort } = useTableSort({
    rows: readEntries(shows),
    columns: COLUMNS,
  })
  const rows = active === null ? shows : [...sorted, ...shows.filter(isWaitingSlot)]
  type HeaderProps = {
    key: Column
    label: string
    className?: string
  }

  const header = ({ key, label, className }: HeaderProps) => (
    <SortHeader
      key={key}
      sort={ariaSort(key)}
      onToggle={() => {
        onSortAll?.()
        toggle(key)
      }}
      className={className}
    >
      {label}
    </SortHeader>
  )
  return (
    <div className={styles.room}>
      <table className={styles.table} aria-label={SHOW_CARD_COPY.shows}>
        <thead>
          <tr>
            {header({ key: FACT_COLUMNS.title, label: COMMON_COPY.title })}
            {header({
              key: FACT_COLUMNS.years,
              label: SHOW_CARD_COPY.years,
              className: `${styles.number} ${styles.spare}`,
            })}
            {header({
              key: FACT_COLUMNS.episodes,
              label: SHOW_CARD_COPY.episodes,
              className: `${styles.number} ${styles.spare}`,
            })}
            {RATING_COLUMNS.map((column) =>
              header({
                key: column.source,
                label: column.label,
                className: `${styles.number} ${styles.roomy}`,
              }),
            )}
            <th scope="col">
              <span className="visually-hidden">{COMMON_COPY.play}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((entry) =>
            isWaitingSlot(entry) ? (
              <WaitingRow key={slotEntryKey(entry.at)} slot={entry} />
            ) : (
              <ShowRow key={entry.show.id} entry={entry} />
            ),
          )}
        </tbody>
      </table>
    </div>
  )
}

type ShowTileProps = { entry: ShowEntry; sort: MediaSort | undefined }

// One show as a tile: a card with a small poster, its title and facts beside it.
const ShowTile = ({ entry, sort }: ShowTileProps) => {
  const select = useSelectable({ key: showEntryKey(entry.show), title: entry.show.title })
  const sorted = sort ? showSortFact({ entry, sort }) : null
  const facts = [
    showYears({ year: entry.show.year, endedYear: entry.endedYear }),
    COMMON_COPY.episodes(entry.episodes),
  ].filter((fact): fact is string => fact != null)
  const isStarted =
    watchedStateOf({ watched: entry.watchedEpisodes, total: entry.episodes }) !==
    WATCHED_STATES.unwatched
  return (
    <li className={styles.tile} data-entry={showEntryKey(entry.show)} {...select.rootProps}>
      <SelectCheckbox select={select} className={styles.select} />
      <SmallPoster entry={entry} />
      <div className={styles.body}>
        <CardLink
          to={showPath(entry.show.id)}
          className={styles.title}
          tabIndex={select.linkTabIndex}
        >
          {entry.show.title}
        </CardLink>
        {sorted && <span className={styles.sorted}>{sorted}</span>}
        <span className={styles.facts}>
          {facts.map((fact) => (
            <span key={fact} className={styles.fact}>
              {fact}
            </span>
          ))}
          {isStarted && (
            <span className={styles.fact}>
              <WatchedCount watched={entry.watchedEpisodes} total={entry.episodes} />
            </span>
          )}
        </span>
        {entry.show.ratings.length > 0 && <RatingChip ratings={entry.show.ratings} />}
      </div>
      {!select.selecting && !!entry.next && <NextPlay title={entry.show.title} next={entry.next} />}
    </li>
  )
}

type WaitingTileProps = { slot: WaitingSlot }

// A show's tile on its way: its poster's place, a line for its title and one for its facts.
const WaitingTile = ({ slot }: WaitingTileProps) => (
  <li className={styles.tile} {...slotProps(slot)}>
    <span className={styles.frame}>
      <Bone shape="fill" />
    </span>
    <div className={styles.body}>
      <Bone shape="text" width="most" />
      <Bone shape="small" width="half" />
    </div>
  </li>
)

type ShowTilesProps = {
  // The shows, or the places of those not read yet, which stand in as tiles on their way.
  shows: readonly Slotted<ShowEntry>[]
  // The order the listing is in, whose value each tile shows.
  sort?: MediaSort
}

// Every show as a tile, as many side by side as fit, each a small poster beside its facts.
export const ShowTiles = ({ shows, sort }: ShowTilesProps) => (
  <ul className={styles.tiles} aria-label={SHOW_CARD_COPY.shows}>
    {shows.map((entry) =>
      isWaitingSlot(entry) ? (
        <WaitingTile key={slotEntryKey(entry.at)} slot={entry} />
      ) : (
        <ShowTile key={entry.show.id} entry={entry} sort={sort} />
      ),
    )}
  </ul>
)
