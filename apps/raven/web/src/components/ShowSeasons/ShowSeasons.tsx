import {
  ITEM_TYPES,
  type ItemDetails,
  type SeasonSummary,
  formatRuntime,
  inLibraryIfNamed,
  seasonPosterIn,
  itemPath,
  seasonEntryKey,
  showPath,
} from '@raven/core'
import type { ComponentType, ReactNode } from 'react'
import { useId, useState } from 'react'
import { Link } from 'react-router-dom'
import { BUTTON_TONES, Button, type IconName } from '@raven/ui'
import { KeyedView, type ViewOf, type ViewsOf } from '@raven/ui/headless'
import { ImageEditorDialog } from '@/components/ImageEditor/ImageEditorDialog'
import { PictureEditButton } from '@/components/PictureEditButton/PictureEditButton'
import { SectionHeading } from '@/components/SectionHeading/SectionHeading'
import { SelectCheckbox } from '@/components/SelectCheckbox/SelectCheckbox'
import { SHOW_SEASONS_COPY } from '@/components/ShowSeasons/copy'
import styles from '@/components/ShowSeasons/ShowSeasons.module.scss'
import { WatchedCount } from '@/components/WatchedCount/WatchedCount'
import { COMMON_COPY } from '@/lib/copy'
import { POSTER_SIZES, posterSources } from '@/lib/posters'
import { useCanManage } from '@/lib/management'
import { useSelectable } from '@/lib/useSelectable'
import { SEASON_VIEWS, type SeasonView, useSeasonView } from '@/stores/seasonView'
import { ViewportImage } from '@/components/ViewportImage/ViewportImage'

const SEASON_POSTER_KEYS = { picture: 'picture', number: 'number' } as const

type SeasonPictureProps = { poster: NonNullable<ReturnType<typeof posterSources>> }

const SeasonPicture = ({ poster }: SeasonPictureProps) => <ViewportImage {...poster} alt="" />

type SeasonNumberProps = { number: ReactNode }

const SeasonNumber = ({ number }: SeasonNumberProps) => <span aria-hidden="true">{number}</span>

type SeasonPosterProps = {
  [SEASON_POSTER_KEYS.picture]: SeasonPictureProps
  [SEASON_POSTER_KEYS.number]: SeasonNumberProps
}

const SEASON_POSTERS = {
  [SEASON_POSTER_KEYS.picture]: SeasonPicture,
  [SEASON_POSTER_KEYS.number]: SeasonNumber,
} as const satisfies ViewsOf<SeasonPosterProps>

type SeasonPosterOfProps = { season: SeasonSummary }

// A season's poster where it has one, else its number in the poster's place.
const seasonPosterOf = ({ season }: SeasonPosterOfProps): ViewOf<SeasonPosterProps> => {
  const poster = posterSources({ item: season, sizes: POSTER_SIZES.season })
  if (poster) return { key: SEASON_POSTER_KEYS.picture, props: { poster } }
  return { key: SEASON_POSTER_KEYS.number, props: { number: season.season ?? '' } }
}

// A season's whole runtime, "9h 30m", or null when no episode of it has one.
const seasonRuntime = (season: SeasonSummary): string | null =>
  formatRuntime((season.runtime ?? 0) * 60)

type SeasonLinkOfProps = {
  season: SeasonSummary
  show: ItemDetails
  // The library the show's page is in, which the season's page stays in; null for none.
  libraryId: number | null
}

const seasonLinkOf = ({ season, show, libraryId }: SeasonLinkOfProps): string =>
  inLibraryIfNamed({ page: itemPath(season) ?? showPath(show.id), libraryId })

type SeasonProps = SeasonLinkOfProps & {
  // Opens Edit images for the season, from an edit mark over its poster; left out where the viewer cannot manage.
  onEdit?: () => void
}

// One season in the grid: its poster, name, episodes on disk and whole runtime.
const SeasonCard = ({ season, show, libraryId, onEdit }: SeasonProps) => {
  const select = useSelectable({ key: seasonEntryKey(season), title: season.title })
  const facts = [COMMON_COPY.episodes(season.episodeCount), seasonRuntime(season)].filter(
    (fact) => fact != null,
  )
  return (
    <li className={styles.card} data-entry={seasonEntryKey(season)} {...select.rootProps}>
      <SelectCheckbox select={select} className={styles.select} />
      <Link
        to={seasonLinkOf({ season, show, libraryId })}
        className={styles.cardLink}
        tabIndex={select.linkTabIndex}
      >
        <span className={styles.poster}>
          <KeyedView<SeasonPosterProps> views={SEASON_POSTERS} view={seasonPosterOf({ season })} />
          <WatchedCount
            watched={season.watchedCount}
            total={season.episodeCount}
            className={styles.watched}
          />
        </span>
        <span className={styles.text}>
          <span className={styles.title}>{season.title}</span>
          <span className={styles.facts}>{facts.join(SHOW_SEASONS_COPY.factSeparator)}</span>
        </span>
      </Link>
      {onEdit && !select.selecting && (
        <span className={styles.editLayer}>
          <PictureEditButton title={season.title} onEdit={onEdit} className={styles.edit} />
        </span>
      )}
    </li>
  )
}

// One season in the table: its name, then its episodes, how many are watched and its runtime.
const SeasonRow = ({ season, show, libraryId }: SeasonProps) => {
  const select = useSelectable({ key: seasonEntryKey(season), title: season.title })
  return (
    <tr className={styles.row} data-entry={seasonEntryKey(season)} {...select.rootProps}>
      <th scope="row" className={styles.nameCell}>
        <SelectCheckbox select={select} />
        <Link
          to={seasonLinkOf({ season, show, libraryId })}
          className={styles.rowLink}
          tabIndex={select.linkTabIndex}
        >
          <span className={styles.thumb}>
            <KeyedView<SeasonPosterProps>
              views={SEASON_POSTERS}
              view={seasonPosterOf({ season })}
            />
          </span>
          <span className={styles.title}>{season.title}</span>
        </Link>
      </th>
      <td className={styles.number}>{season.episodeCount}</td>
      <td className={styles.number}>
        {SHOW_SEASONS_COPY.watched({ watched: season.watchedCount, total: season.episodeCount })}
      </td>
      <td className={styles.number}>{seasonRuntime(season) ?? SHOW_SEASONS_COPY.noRuntime}</td>
    </tr>
  )
}

type SeasonsViewProps = {
  seasons: readonly SeasonSummary[]
  show: ItemDetails
  libraryId: number | null
  labelledBy: string
  // Opens Edit images for a season; null where the viewer cannot manage.
  onEdit: ((season: SeasonSummary) => void) | null
}

// The seasons as posters, as many to a line as fit, wrapping onto the next.
const SeasonsGrid = ({ seasons, show, libraryId, labelledBy, onEdit }: SeasonsViewProps) => (
  <ul className={styles.grid} aria-labelledby={labelledBy}>
    {seasons.map((season) => (
      <SeasonCard
        key={season.id}
        season={season}
        show={show}
        libraryId={libraryId}
        onEdit={onEdit ? () => onEdit(season) : undefined}
      />
    ))}
  </ul>
)

// The seasons as a table, one row each, for comparing their numbers.
const SeasonsTable = ({ seasons, show, libraryId, labelledBy }: SeasonsViewProps) => (
  <div className={styles.tableWrap}>
    <table className={styles.table} aria-labelledby={labelledBy}>
      <thead>
        <tr>
          <th scope="col">{SHOW_SEASONS_COPY.columns.season}</th>
          <th scope="col" className={styles.number}>
            {SHOW_SEASONS_COPY.columns.episodes}
          </th>
          <th scope="col" className={styles.number}>
            {SHOW_SEASONS_COPY.columns.watched}
          </th>
          <th scope="col" className={styles.number}>
            {SHOW_SEASONS_COPY.columns.runtime}
          </th>
        </tr>
      </thead>
      <tbody>
        {seasons.map((season) => (
          <SeasonRow key={season.id} season={season} show={show} libraryId={libraryId} />
        ))}
      </tbody>
    </table>
  </div>
)

const SEASON_VIEW_COMPONENTS = {
  [SEASON_VIEWS.grid]: SeasonsGrid,
  [SEASON_VIEWS.table]: SeasonsTable,
} as const satisfies Record<SeasonView, ComponentType<SeasonsViewProps>>

const SEASON_VIEW_ICONS = {
  [SEASON_VIEWS.grid]: 'grid',
  [SEASON_VIEWS.table]: 'list',
} as const satisfies Record<SeasonView, IconName>

// Grid or Table, as one segmented control beside the heading.
const SeasonViewToggle = () => {
  const view = useSeasonView((state) => state.view)
  const setView = useSeasonView((state) => state.setView)
  return (
    <fieldset className={styles.views}>
      <legend className="visually-hidden">{SHOW_SEASONS_COPY.view}</legend>
      {Object.values(SEASON_VIEWS).map((option) => (
        <Button
          key={option}
          tone={BUTTON_TONES.ghost}
          icon={SEASON_VIEW_ICONS[option]}
          className={styles.view}
          aria-label={SHOW_SEASONS_COPY.views[option]}
          title={SHOW_SEASONS_COPY.views[option]}
          aria-pressed={view === option}
          onClick={() => setView(option)}
        />
      ))}
    </fieldset>
  )
}

type ShowSeasonsProps = {
  seasons: readonly SeasonSummary[]
  show: ItemDetails
  // The library the show's page shows it as, whose season posters it shows and whose season pages it opens; null for none.
  libraryId: number | null
}

/**
 * A show's seasons under their heading, as a wrapping grid of posters or as
 * a table, whichever the viewer last picked; each says how many of its
 * episodes are on disk and how long they run together. Each poster is the
 * library's, and while the viewer may manage, an edit mark over it on hover
 * opens Edit images for that season.
 */
export const ShowSeasons = ({ seasons, show, libraryId }: ShowSeasonsProps) => {
  const headingId = useId()
  const view = useSeasonView((state) => state.view)
  const canManage = useCanManage()
  const [editing, setEditing] = useState<SeasonSummary | null>(null)
  const View = SEASON_VIEW_COMPONENTS[view]
  const shown = seasons.map((season) => seasonPosterIn({ season, libraryId }))
  return (
    <section className={styles.seasons} aria-labelledby={headingId}>
      <SectionHeading id={headingId} aside={<SeasonViewToggle />}>
        {SHOW_SEASONS_COPY.heading}
      </SectionHeading>
      <View
        seasons={shown}
        show={show}
        libraryId={libraryId}
        labelledBy={headingId}
        onEdit={canManage ? setEditing : null}
      />
      {canManage && editing && (
        <ImageEditorDialog
          itemId={editing.id}
          itemKind={ITEM_TYPES.season}
          libraryId={libraryId}
          onClose={() => setEditing(null)}
        />
      )}
    </section>
  )
}
