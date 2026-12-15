import {
  type MatchItemType,
  type MediaItem,
  type RatingSource,
  type Rating,
  cardLink,
  cardTitle,
  formatBitrate,
  formatBytes,
  formatRuntime,
  mediaEntryKey,
  sortTitle,
} from '@raven/core'
import { TABLE_SORT_DIRECTIONS, type SortColumn } from '@/lib/tableSort'
import type { ComponentType } from 'react'
import { CardLink } from '@/components/CardLink/CardLink'
import { FavouriteMark } from '@/components/FavouriteMark/FavouriteMark'
import { MENU_PLACEMENTS } from '@/components/MediaMenu/MediaMenu'
import { useCardMenu } from '@/components/MediaMenu/useCardMenu'
import { PosterImage } from '@/components/PosterImage/PosterImage'
import { SCORE_RING_SIZES, ScoreRing } from '@/components/ScoreRing/ScoreRing'
import { PictureChips } from '@raven/ui'
import { PartlyWatched, ResumeBar } from '@/components/ResumeBar/ResumeBar'
import { SelectCheckbox } from '@/components/SelectCheckbox/SelectCheckbox'
import { SortHeader } from '@/components/SortHeader/SortHeader'
import { WatchedMark } from '@/components/WatchedMark/WatchedMark'
import { api } from '@/lib/api'
import { POSTER_SIZES } from '@/lib/posters'
import { useTableSort } from '@/lib/useTableSort'
import { useSelectable } from '@/lib/useSelectable'
import { ViewportImage } from '@/components/ViewportImage/ViewportImage'
import { MEDIA_LIST_COPY } from '@/components/MediaList/copy'
import styles from '@/components/MediaList/MediaList.module.scss'
import { COMMON_COPY } from '@/lib/copy'
import { RATING_COLUMNS, RatingCells, ratingSortColumns } from '@/lib/ratingColumns'
import { CARD_PICTURES, type CardPicture } from '@/lib/cardPictures'
import { useDrawnFirst } from '@/lib/useDrawnFirst'
import { Bone } from '@/components/Skeleton/Skeleton'
import {
  type Slotted,
  type WaitingSlot,
  isWaitingSlot,
  readEntries,
  slotEntryKey,
  slotProps,
} from '@/lib/listingSlots'

const day = new Intl.DateTimeFormat(undefined, {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})

type RowPictureProps = { media: MediaItem }

type PosterPictureProps = RowPictureProps

const PosterPicture = ({ media }: PosterPictureProps) => (
  <>
    <PosterImage media={media} sizes={POSTER_SIZES.list} />
    <ScoreRing ratings={media.item?.ratings ?? []} size={SCORE_RING_SIZES.small} />
  </>
)

type FramePictureProps = RowPictureProps

const FramePicture = ({ media }: FramePictureProps) => {
  const thumbnail = api.thumbnailUrl(media)
  return thumbnail && <ViewportImage className={styles.thumbnail} src={thumbnail} alt="" />
}

const ROW_PICTURE_VIEWS = {
  [CARD_PICTURES.poster]: PosterPicture,
  [CARD_PICTURES.frame]: FramePicture,
} as const satisfies Record<CardPicture, ComponentType<RowPictureProps>>

type MediaRowProps = {
  media: MediaItem
  movies: boolean
  matchType: MatchItemType | null
}

/**
 * One video as a table row, its small poster or frame grab before its
 * title; a right click on either opens the row's menu. The picture is a
 * second way to the same place, so it stays out of the tab order and the
 * reading order. In a Movies library the title opens the movie's page.
 */
const MediaRow = ({ media, movies, matchType }: MediaRowProps) => {
  const menu = useCardMenu({ media, matchType, placement: MENU_PLACEMENTS.inline })
  const { title, date } = cardTitle(media)
  const select = useSelectable({ key: mediaEntryKey(media), title })
  const link = cardLink({ media, hasPages: movies })
  const RowPictureView = ROW_PICTURE_VIEWS[movies ? CARD_PICTURES.poster : CARD_PICTURES.frame]
  return (
    <tr className={menu.hostClass} data-entry={mediaEntryKey(media)} {...select.rootProps}>
      <th scope="row" className={styles.titleHeader}>
        <div className={styles.titleCell}>
          <SelectCheckbox select={select} className={styles.select} />
          <CardLink
            {...link}
            className={movies ? styles.poster : styles.frame}
            tabIndex={-1}
            aria-hidden="true"
            onContextMenu={menu.onContextMenu}
          >
            <RowPictureView media={media} />
          </CardLink>
          <CardLink
            {...link}
            className={styles.title}
            tabIndex={select.linkTabIndex}
            onContextMenu={menu.onContextMenu}
          >
            {title}
          </CardLink>
          <span className={styles.mark}>
            <WatchedMark watched={media.watched} />
            <FavouriteMark media={media} />
          </span>
          <ResumeBar media={media} tone="inline" className={styles.resume} />
          <PartlyWatched media={media} />
        </div>
      </th>
      {movies && (
        <RatingCells ratings={ratingsOf(media)} className={`${styles.score} ${styles.roomy}`} />
      )}
      <td className={movies ? `${styles.number} ${styles.spare}` : styles.number}>
        {formatRuntime(media.duration)}
      </td>
      <td className={movies ? styles.extra : styles.roomy}>
        <PictureChips media={media} />
      </td>
      <td className={`${styles.number} ${styles.extra}`}>{formatBytes(media.size)}</td>
      <td className={`${styles.number} ${styles.extra}`}>{formatBitrate(media.bitrate)}</td>
      <td className={styles.extra}>{day.format(new Date(media.addedAt))}</td>
      <td className={movies ? undefined : styles.extra}>
        {movies ? (date ?? '') : day.format(new Date(media.changedAt))}
      </td>
      <td className={styles.menuCell}>{menu.menu}</td>
    </tr>
  )
}

// The columns besides the scores that the video table sorts by.
const FACT_COLUMNS = {
  title: 'title',
  length: 'length',
  resolution: 'resolution',
  size: 'size',
  bitrate: 'bitrate',
  added: 'added',
  changed: 'changed',
  released: 'released',
} as const

type Column = (typeof FACT_COLUMNS)[keyof typeof FACT_COLUMNS] | RatingSource

const ratingsOf = (media: MediaItem): readonly Rating[] => media.item?.ratings ?? []

const COLUMNS: Record<Column, SortColumn<MediaItem>> = {
  [FACT_COLUMNS.title]: {
    value: (media) => sortTitle(cardTitle(media).title),
    first: TABLE_SORT_DIRECTIONS.asc,
  },
  ...ratingSortColumns({ ratingsOf }),
  [FACT_COLUMNS.length]: { value: (media) => media.duration, first: TABLE_SORT_DIRECTIONS.desc },
  [FACT_COLUMNS.resolution]: {
    value: (media) =>
      media.width != null && media.height != null ? media.width * media.height : null,
    first: TABLE_SORT_DIRECTIONS.desc,
  },
  [FACT_COLUMNS.size]: { value: (media) => media.size, first: TABLE_SORT_DIRECTIONS.desc },
  [FACT_COLUMNS.bitrate]: { value: (media) => media.bitrate, first: TABLE_SORT_DIRECTIONS.desc },
  [FACT_COLUMNS.added]: { value: (media) => media.addedAt, first: TABLE_SORT_DIRECTIONS.desc },
  [FACT_COLUMNS.changed]: { value: (media) => media.changedAt, first: TABLE_SORT_DIRECTIONS.desc },
  // The cell's own fallback: a movie TMDB gave no day sorts by its year, which sorts before any day in it.
  [FACT_COLUMNS.released]: {
    value: (media) => {
      const year = media.item?.year ?? media.year
      return media.item?.released ?? (year == null ? null : String(year))
    },
    first: TABLE_SORT_DIRECTIONS.desc,
  },
}

// The columns a row has beside its title: the facts, the menu's, and a Movies library's scores.
const FACTS_SPAN = 7

type WaitingRowProps = { slot: WaitingSlot; isMovies: boolean }

// A row on its way, across the table: its picture's place and a line for its title.
const WaitingRow = ({ slot, isMovies }: WaitingRowProps) => (
  <tr {...slotProps(slot)}>
    <td colSpan={1 + FACTS_SPAN + (isMovies ? RATING_COLUMNS.length : 0)}>
      <span className={styles.titleCell}>
        <span className={isMovies ? styles.poster : styles.frame}>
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

type MediaListProps = {
  // The videos, or the places of those not read yet, which stand in as rows on their way.
  items: readonly Slotted<MediaItem>[]
  // A Movies library: titles open the movie's page, and the ratings and release date get columns.
  movies?: boolean
  // What the library matches its files to, for the menu's Fix match.
  matchType?: MatchItemType | null
  /**
   * Reads the rows not read yet, so a click on a column sorts every row;
   * until they come the rows read sort, the rest after them.
   */
  onSortAll?: () => void
}

/**
 * Every video as a row of facts, each column sortable with a click (the
 * library's own order comes back on the third). The columns go by the room
 * the table has: a narrow one keeps title, length and resolution, then
 * drops resolution too, so titles have room to read.
 */
export const MediaList = ({
  items,
  movies = false,
  matchType = null,
  onSortAll,
}: MediaListProps) => {
  const { sorted, active, toggle, ariaSort } = useTableSort({
    rows: readEntries(items),
    columns: COLUMNS,
  })
  const rows = active === null ? items : [...sorted, ...items.filter(isWaitingSlot)]
  const drawn = useDrawnFirst({ items: rows })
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
      <table
        className={movies ? `${styles.table} ${styles.movies}` : styles.table}
        aria-label={MEDIA_LIST_COPY.table}
      >
        <thead>
          <tr>
            {header({ key: FACT_COLUMNS.title, label: COMMON_COPY.title })}
            {movies &&
              RATING_COLUMNS.map((column) =>
                header({
                  key: column.source,
                  label: column.label,
                  className: `${styles.score} ${styles.roomy}`,
                }),
              )}
            {header({
              key: FACT_COLUMNS.length,
              label: MEDIA_LIST_COPY.length,
              className: movies ? `${styles.number} ${styles.spare}` : styles.number,
            })}
            {header({
              key: FACT_COLUMNS.resolution,
              label: MEDIA_LIST_COPY.resolution,
              className: movies ? styles.extra : styles.roomy,
            })}
            {header({
              key: FACT_COLUMNS.size,
              label: MEDIA_LIST_COPY.size,
              className: `${styles.number} ${styles.extra}`,
            })}
            {header({
              key: FACT_COLUMNS.bitrate,
              label: MEDIA_LIST_COPY.bitrate,
              className: `${styles.number} ${styles.extra}`,
            })}
            {header({
              key: FACT_COLUMNS.added,
              label: MEDIA_LIST_COPY.added,
              className: styles.extra,
            })}
            {header({
              key: movies ? FACT_COLUMNS.released : FACT_COLUMNS.changed,
              label: movies ? MEDIA_LIST_COPY.released : MEDIA_LIST_COPY.changed,
              className: movies ? undefined : styles.extra,
            })}
            <th scope="col">
              <span className="visually-hidden">{MEDIA_LIST_COPY.actions}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {drawn.map((item) =>
            isWaitingSlot(item) ? (
              <WaitingRow key={slotEntryKey(item.at)} slot={item} isMovies={movies} />
            ) : (
              <MediaRow key={item.id} media={item} movies={movies} matchType={matchType} />
            ),
          )}
        </tbody>
      </table>
    </div>
  )
}
