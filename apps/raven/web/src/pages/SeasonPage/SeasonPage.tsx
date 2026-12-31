import { useQuery } from '@tanstack/react-query'
import {
  DOWNLOAD_TARGET_KINDS,
  type EpisodeSummary,
  type ItemDetails,
  ROUTE_STATES,
  type RouteQuery,
  SESSION_KINDS,
  SHOW_SESSION,
  type ViewingSession,
  episodeCode,
  episodeEntryKey,
  episodeRowFacts,
  episodesOf,
  episodesWatched,
  firstEpisodeIn,
  nextEpisodeIn,
  routeState,
  seasonFacts,
  watchLink,
  watchedCountLabel,
  watchedStateOf,
  WATCH_TARGET_KINDS,
  ITEM_IMAGE_KINDS,
  WATCHED_STATES,
  episodePath,
  heldLibrary,
  inLibraryIfNamed,
  showPath,
  ITEM_TYPES,
  picturesIn,
} from '@raven/core'
import { type ReactNode, useId, useState } from 'react'
import { Link } from 'react-router-dom'
import { BUTTON_TONES, Button, ButtonLink, Icon, FactText } from '@raven/ui'
import { KeyedView, type ViewOf, type ViewsOf } from '@raven/ui/headless'
import { PLAY_ALL_COPY } from '@/components/PlayAllButton/copy'
import { AdminOnly } from '@/components/AdminOnly/AdminOnly'
import { ImageEditorDialog } from '@/components/ImageEditor/ImageEditorDialog'
import { COMMON_COPY } from '@/lib/copy'
import { useCanManage } from '@/lib/management'
import { useWatchWarmUp } from '@/lib/warmUp'
import { DownloadButton } from '@/components/DownloadButton/DownloadButton'
import { FavouriteButton } from '@/components/FavouriteButton/FavouriteButton'
import {
  Dotted,
  ItemHeader,
  ItemHeaderSkeleton,
  itemBackdrop,
  PICTURE_SHAPES,
} from '@/components/ItemHeader/ItemHeader'
import { PartlyWatched, ResumeBar } from '@/components/ResumeBar/ResumeBar'
import { RouteView } from '@/components/RouteState/RouteState'
import { SectionHeading } from '@/components/SectionHeading/SectionHeading'
import { SelectButton } from '@/components/SelectButton/SelectButton'
import { SelectCheckbox } from '@/components/SelectCheckbox/SelectCheckbox'
import { SelectionBar } from '@/components/SelectionBar/SelectionBar'
import { SelectionScope, sourceOf } from '@/components/SelectionScope/SelectionScope'
import { ShuffleButton } from '@/components/ShuffleButton/ShuffleButton'
import { Summary } from '@/components/Summary/Summary'
import { TmdbCredit } from '@/components/TmdbCredit/TmdbCredit'
import { WatchedMark } from '@/components/WatchedMark/WatchedMark'
import { WATCHED_VALUES } from '@raven/ui/headless'
import { WatchedToggle } from '@/components/WatchedToggle/WatchedToggle'
import { episodeStill, itemPicture } from '@/lib/itemPicture'
import { itemQuery } from '@/lib/queries'
import { usePageLibrary, useRouteId } from '@/lib/routeQuery'
import { UserRatingButton } from '@/components/UserRating/UserRatingButton'
import { USER_RATING_COPY } from '@/components/UserRating/copy'
import { useItemFavourite } from '@/lib/useItemFavourite'
import { useSelectable } from '@/lib/useSelectable'
import { useWatchedToggle } from '@/lib/useWatchedChange'
import { SEASON_COPY } from '@/pages/SeasonPage/copy'
import styles from '@/pages/SeasonPage/SeasonPage.module.scss'
import { ViewportImage } from '@/components/ViewportImage/ViewportImage'

// A season's page plays the rest of that season, then stops.
const SEASON_SESSION: ViewingSession = { kind: SESSION_KINDS.season }

const STILL_KEYS = { picture: 'picture', number: 'number' } as const

// How wide a row shows its episode's still: the row's `--still-width`.
const STILL_SIZES = 'auto, (max-width: 64rem) 13.75rem, 16.25rem'

type StillPictureProps = { src: string; srcSet: string | null }

const StillPicture = ({ src, srcSet }: StillPictureProps) => (
  <ViewportImage src={src} srcSet={srcSet ?? undefined} sizes={STILL_SIZES} alt="" />
)

type StillNumberProps = { number: ReactNode }

const StillNumber = ({ number }: StillNumberProps) => (
  <span className={styles.stillPlaceholder}>{number}</span>
)

type StillProps = {
  [STILL_KEYS.picture]: StillPictureProps
  [STILL_KEYS.number]: StillNumberProps
}

const STILLS = {
  [STILL_KEYS.picture]: StillPicture,
  [STILL_KEYS.number]: StillNumber,
} as const satisfies ViewsOf<StillProps>

type StillOfProps = { episode: EpisodeSummary }

// An episode's still where it has one, else its number in the still's place.
const stillOf = ({ episode }: StillOfProps): ViewOf<StillProps> => {
  const { url, srcSet } = episodeStill(episode)
  if (url !== null) return { key: STILL_KEYS.picture, props: { src: url, srcSet } }
  return { key: STILL_KEYS.number, props: { number: episode.episode ?? '' } }
}

type EpisodeRowProps = {
  episode: EpisodeSummary
  // The library the season's page is in, which the episode's page stays in; null for none.
  libraryId: number | null
}

/**
 * One episode on disk, on a row that lights under the pointer: its still
 * with the check or where playback stopped, its number and title, air date
 * and length, three lines of summary, then Watched and Play.
 */
const EpisodeRow = ({ episode, libraryId }: EpisodeRowProps) => {
  const page = inLibraryIfNamed({ page: episodePath(episode.id), libraryId })
  const select = useSelectable({ key: episodeEntryKey(episode), title: episode.title })
  const toggle = useWatchedToggle({
    state: episode.watched ? WATCHED_STATES.watched : WATCHED_STATES.unwatched,
    targets: [{ kind: WATCH_TARGET_KINDS.item, id: episode.id, libraryId: null }],
  })
  const file = episode.primary ?? undefined
  const facts = episodeRowFacts(episode)

  return (
    <li className={styles.episode} data-entry={episodeEntryKey(episode)} {...select.rootProps}>
      <SelectCheckbox select={select} className={styles.select} />
      <Link to={page} className={styles.still} tabIndex={-1} aria-hidden="true">
        <KeyedView<StillProps> views={STILLS} view={stillOf({ episode })} />
        <span className={styles.overlay}>
          <WatchedMark decorative watched={episode.watched} className={styles.watched} />
          {file && <ResumeBar media={file} className={styles.resume} />}
        </span>
      </Link>
      <div className={styles.body}>
        <p className={styles.heading}>
          {episode.episode != null && (
            <span className={styles.code}>{SEASON_COPY.episodeNumber(episode.episode)}</span>
          )}
          <Link to={page} className={styles.title} tabIndex={select.linkTabIndex}>
            {episode.title}
          </Link>
        </p>
        {facts.length > 0 && (
          <span className={styles.facts}>
            <Dotted
              parts={facts.map((fact) => (
                <FactText key={fact} fact={fact} />
              ))}
            />
          </span>
        )}
        {episode.summary && <p className={styles.overview}>{episode.summary}</p>}
        {file && <PartlyWatched media={file} />}
      </div>
      {!select.selecting && (
        <span className={styles.actions}>
          <WatchedToggle {...toggle} label={SEASON_COPY.watched(episode.title)} />
          {file && (
            <Link
              {...watchLink({ media: file, session: SEASON_SESSION })}
              className={styles.play}
              aria-label={SEASON_COPY.playEpisode(episode.title)}
            >
              <Icon name="play" size={14} />
            </Link>
          )}
        </span>
      )}
    </li>
  )
}

type SeasonViewProps = { show: ItemDetails; season: ItemDetails }

const SeasonView = ({ show, season }: SeasonViewProps) => {
  const ids = { title: useId(), episodes: useId() }
  const episodes = episodesOf(season)
  const { watched: watchedCount, total: count } = episodesWatched(episodes)
  const next = nextEpisodeIn(episodes)
  const nextFile = next?.primary ?? null
  useWatchWarmUp(nextFile?.id ?? null)
  const firstFile = firstEpisodeIn(episodes)?.primary ?? null
  const nextCode = next ? episodeCode(next) : null
  const canManage = useCanManage()
  const [isEditingImages, setEditingImages] = useState(false)
  /**
   * The library the season was opened from, else the one its files play
   * from: the page's poster choice, where Edit images starts and the library
   * its links stay in.
   */
  const libraryId =
    heldLibrary({ details: season, named: usePageLibrary() }) ??
    nextFile?.libraryId ??
    firstFile?.libraryId ??
    season.libraryPictures?.[0]?.libraryId ??
    null
  const pictures = picturesIn({ details: season, libraryId })
  const editImages = () => setEditingImages(true)
  const hasFiles = episodes.some((episode) => episode.primary != null)
  const toggle = useWatchedToggle({
    state: watchedStateOf({ watched: watchedCount, total: count }),
    targets: [{ kind: WATCH_TARGET_KINDS.item, id: season.id, libraryId: null }],
  })
  const watchedWords = watchedCountLabel({ watched: watchedCount, total: count })
  const favourite = useItemFavourite({ item: season })
  return (
    <SelectionScope
      {...sourceOf(
        episodes.map((episode) => [
          episodeEntryKey(episode),
          [{ kind: WATCH_TARGET_KINDS.item, id: episode.id, libraryId: null }],
        ]),
      )}
    >
      <article className={styles.page} aria-labelledby={ids.title}>
        <ItemHeader
          back={{ to: inLibraryIfNamed({ page: showPath(show.id), libraryId }), label: show.title }}
          titleId={ids.title}
          eyebrow={[show.title]}
          title={season.title}
          byline={null}
          contentRating={show.contentRating}
          facts={seasonFacts(season)}
          ratings={[]}
          progress={count > 0 ? { fraction: watchedCount / count, label: watchedWords } : undefined}
          picture={{
            shape: PICTURE_SHAPES.poster,
            ...itemPicture({
              id: season.id,
              kind: ITEM_IMAGE_KINDS.poster,
              version: pictures.posterVersion,
            }),
            onEdit: canManage ? editImages : undefined,
          }}
          backdrop={itemBackdrop({ id: show.id, version: show.backdropVersion })}
          status={[
            {
              caption: USER_RATING_COPY.caption,
              control: <UserRatingButton item={season} isCompact />,
            },
            {
              caption: COMMON_COPY.watched,
              control: <WatchedToggle {...toggle} values={WATCHED_VALUES.group} />,
            },
            {
              caption: COMMON_COPY.favourite,
              control: season.favourite != null && (
                <FavouriteButton isFavourite={season.favourite} onToggle={favourite.mutate} />
              ),
            },
          ]}
          manage={
            <AdminOnly>
              <Button
                icon="edit"
                aria-haspopup="dialog"
                title={COMMON_COPY.editImages}
                onClick={editImages}
              >
                {COMMON_COPY.editImages}
              </Button>
            </AdminOnly>
          }
        >
          {nextFile && (
            <ButtonLink
              tone={BUTTON_TONES.primary}
              icon="play"
              {...watchLink({ media: nextFile, session: SEASON_SESSION })}
            >
              {SEASON_COPY.play(nextCode)}
            </ButtonLink>
          )}
          {firstFile && (
            <ButtonLink icon="play" {...watchLink({ media: firstFile, session: SHOW_SESSION })}>
              {PLAY_ALL_COPY.playAll}
            </ButtonLink>
          )}
          {hasFiles && (
            <ShuffleButton itemId={season.id}>{SEASON_COPY.shuffleSeason}</ShuffleButton>
          )}
          {hasFiles && (
            <ShuffleButton itemId={show.id} isWholeShow>
              {SEASON_COPY.shuffleShow}
            </ShuffleButton>
          )}
          <DownloadButton target={{ kind: DOWNLOAD_TARGET_KINDS.item, itemId: season.id }} />
          <SelectButton />
        </ItemHeader>

        <Summary tagline={null} summary={season.summary} />

        <section aria-labelledby={ids.episodes} className={styles.episodes}>
          <SectionHeading id={ids.episodes} aside={count > 0 && watchedWords}>
            {SEASON_COPY.episodes}
          </SectionHeading>
          <ol className={styles.list}>
            {episodes.map((episode) => (
              <EpisodeRow key={episode.id} episode={episode} libraryId={libraryId} />
            ))}
          </ol>
        </section>

        <TmdbCredit />

        <SelectionBar />

        <AdminOnly>
          {isEditingImages && (
            <ImageEditorDialog
              itemId={season.id}
              itemKind={ITEM_TYPES.season}
              libraryId={libraryId}
              onClose={() => setEditingImages(false)}
            />
          )}
        </AdminOnly>
      </article>
    </SelectionScope>
  )
}

type SeasonRouteProps = { show: RouteQuery<ItemDetails>; season: RouteQuery<ItemDetails> }

// The show then the season on their way, failing or not there, else both.
const seasonRoute = ({ show, season }: SeasonRouteProps): RouteQuery<SeasonViewProps> => {
  if (show.state !== ROUTE_STATES.ready) return show
  if (season.state !== ROUTE_STATES.ready) return season
  return { state: ROUTE_STATES.ready, data: { show: show.data, season: season.data } }
}

/**
 * `/shows/:id/seasons/:number`: a season's poster under its show's
 * backdrop, how much of it is watched, Play for the next episode and Shuffle
 * for a random one of the season or the show, its summary, then its episodes
 * on disk in order.
 */
export const SeasonPage = () => {
  const showId = useRouteId()
  const number = useRouteId('number')
  const showQuery = useQuery(itemQuery(showId))
  const summary = showQuery.data?.children.find((child) => child.season === number)
  const seasonQuery = useQuery(itemQuery(summary?.id ?? null))

  const show = routeState({ id: number == null ? null : showId, query: showQuery })
  const season = routeState({ id: summary?.id ?? null, query: seasonQuery })
  return (
    <RouteView
      page={seasonRoute({ show, season })}
      noun={SEASON_COPY.noun}
      shape={<ItemHeaderSkeleton picture={PICTURE_SHAPES.poster} />}
    >
      {(shown) => <SeasonView {...shown} />}
    </RouteView>
  )
}
