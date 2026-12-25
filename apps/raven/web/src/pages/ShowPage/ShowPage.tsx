import { useQuery } from '@tanstack/react-query'
import {
  DOWNLOAD_TARGET_KINDS,
  HERO_PICK_KINDS,
  type ItemDetails,
  TITLE_DISPLAYS,
  createdBy,
  episodeCode,
  firstSeasonIn,
  heldLibrary,
  picturesIn,
  seasonEntryKey,
  seasonsOf,
  seasonsWatched,
  showFacts,
  watchLink,
  watchedStateOf,
  WATCH_TARGET_KINDS,
  MATCH_SUBJECT_KINDS,
  ITEM_IMAGE_KINDS,
  ITEM_TYPES,
  libraryPath,
  showPath,
} from '@raven/core'
import { useId, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AdminOnly } from '@/components/AdminOnly/AdminOnly'
import { AiMatchNote } from '@/components/AiMatchNote/AiMatchNote'
import { BUTTON_TONES, Button, ButtonLink } from '@raven/ui'
import { CastRow } from '@/components/CastRow/CastRow'
import { PlayAllButton } from '@/components/PlayAllButton/PlayAllButton'
import { DownloadButton } from '@/components/DownloadButton/DownloadButton'
import { FavouriteButton } from '@/components/FavouriteButton/FavouriteButton'
import { FixMatchDialog } from '@/components/FixMatchDialog/FixMatchDialog'
import {
  ItemHeader,
  ItemHeaderSkeleton,
  itemBackdrop,
  PICTURE_SHAPES,
  ITEM_HEADER_VARIANTS,
} from '@/components/ItemHeader/ItemHeader'
import { useItemEditors } from '@/components/ItemEditors/ItemEditors'
import { ReviewCards } from '@/components/ReviewCards/ReviewCards'
import { RouteView } from '@/components/RouteState/RouteState'
import { SelectButton } from '@/components/SelectButton/SelectButton'
import { SelectionBar } from '@/components/SelectionBar/SelectionBar'
import { SelectionScope, sourceOf } from '@/components/SelectionScope/SelectionScope'
import { ShuffleButton } from '@/components/ShuffleButton/ShuffleButton'
import { Summary } from '@/components/Summary/Summary'
import { TmdbCredit } from '@/components/TmdbCredit/TmdbCredit'
import { WATCHED_VALUES } from '@raven/ui/headless'
import { WatchedToggle } from '@/components/WatchedToggle/WatchedToggle'
import { HeroToggle } from '@/components/HeroToggle/HeroToggle'
import { RefreshButton } from '@/components/RefreshButton/RefreshButton'
import { api } from '@/lib/api'
import { itemPicture } from '@/lib/itemPicture'
import { displaySettingsQuery, librariesQuery, nextEpisodeInLibraryQuery } from '@/lib/queries'
import { useWatchWarmUp } from '@/lib/warmUp'
import { usePageLibrary, useRouteItem } from '@/lib/routeQuery'
import { UserRatingButton } from '@/components/UserRating/UserRatingButton'
import { USER_RATING_COPY } from '@/components/UserRating/copy'
import { BINGE_COPY } from '@/lib/binge'
import { useItemFavourite } from '@/lib/useItemFavourite'
import { useWatchedToggle } from '@/lib/useWatchedChange'
import { SHOW_COPY } from '@/pages/ShowPage/copy'
import styles from '@/pages/ShowPage/ShowPage.module.scss'
import { COMMON_COPY } from '@/lib/copy'
import { AlsoFromStudio, MoreFromStudio } from '@/components/StudioLinks/StudioLinks'
import { BingeButton } from '@/components/BingeButton/BingeButton'
import { ShowSeasons } from '@/components/ShowSeasons/ShowSeasons'
import { APP_PATHS } from '@/lib/appPaths'
import { useCanManage } from '@/lib/management'

type ShowViewProps = { details: ItemDetails }

const ShowView = ({ details }: ShowViewProps) => {
  const ids = { title: useId() }
  const navigate = useNavigate()
  const [fixing, setFixing] = useState(false)
  // The library the show was opened from, which its page, Play and seasons keep to.
  const named = heldLibrary({ details, named: usePageLibrary() })
  const next = useQuery(nextEpisodeInLibraryQuery({ showId: details.id, libraryId: named }))
  useWatchWarmUp(next.data?.id ?? null)
  const favourite = useItemFavourite({ item: details })
  const canManage = useCanManage()
  // A logo until Settings says to spell titles out, as a fresh install does.
  const showsLogo = (useQuery(displaySettingsQuery).data?.titles ?? null) !== TITLE_DISPLAYS.text
  /**
   * The library it was opened from, else the next episode's, else the first
   * that holds the show, as a show watched to its end has no next episode.
   */
  const libraryId =
    named ??
    next.data?.libraryId ??
    details.versions[0]?.libraryId ??
    details.libraryPictures?.[0]?.libraryId ??
    null
  const known = useQuery(librariesQuery).data ?? []
  const editors = useItemEditors({
    images: { details, libraries: known, libraryId, itemKind: ITEM_TYPES.show },
    metadata: { details, itemKind: ITEM_TYPES.show },
  })
  const libraryName = known.find((entry) => entry.id === libraryId)?.name ?? COMMON_COPY.library
  // Each library holding the show can choose its own pictures.
  const pictures = picturesIn({ details, libraryId })
  const library = {
    to: libraryId == null ? APP_PATHS.libraries : libraryPath(libraryId),
    label: libraryName,
  }
  const code = next.data?.item ? episodeCode(next.data.item) : null
  const seasons = seasonsOf(details)
  const marks = seasonsWatched(seasons)
  const firstSeason = firstSeasonIn(seasons)
  const toggle = useWatchedToggle({
    state: watchedStateOf(marks),
    targets: [{ kind: WATCH_TARGET_KINDS.item, id: details.id, libraryId: null }],
  })

  return (
    <SelectionScope
      {...sourceOf(
        seasons.map((season) => [
          seasonEntryKey(season),
          [{ kind: WATCH_TARGET_KINDS.item, id: season.id, libraryId: null }],
        ]),
      )}
    >
      <article className={styles.page} aria-labelledby={ids.title}>
        <ItemHeader
          back={library}
          library={library}
          variant={ITEM_HEADER_VARIANTS.pulledUp}
          titleId={ids.title}
          eyebrow={[SHOW_COPY.eyebrow]}
          title={details.title}
          logo={showsLogo ? api.logoUrl({ id: details.id, version: pictures.logoVersion }) : null}
          byline={createdBy(details)}
          contentRating={details.contentRating}
          facts={showFacts(details)}
          ratings={details.ratings}
          picture={{
            shape: PICTURE_SHAPES.poster,
            ...itemPicture({
              id: details.id,
              kind: ITEM_IMAGE_KINDS.poster,
              version: pictures.posterVersion,
            }),
            onEdit: canManage ? editors.openImages : undefined,
          }}
          backdrop={itemBackdrop({ id: details.id, version: pictures.backdropVersion })}
          status={[
            {
              caption: USER_RATING_COPY.caption,
              control: <UserRatingButton item={details} isCompact />,
            },
            {
              caption: COMMON_COPY.watched,
              control: <WatchedToggle {...toggle} values={WATCHED_VALUES.group} />,
            },
            { caption: BINGE_COPY.binging, control: <BingeButton item={details} isCompact /> },
            {
              caption: COMMON_COPY.favourite,
              control: details.favourite != null && (
                <FavouriteButton isFavourite={details.favourite} onToggle={favourite.mutate} />
              ),
            },
          ]}
          manage={
            <AdminOnly>
              {editors.buttons}
              <Button icon="search" onClick={() => setFixing(true)}>
                {COMMON_COPY.fixMatch}
              </Button>
              <RefreshButton itemId={details.id} />
              <HeroToggle pick={{ kind: HERO_PICK_KINDS.item, id: details.id, libraryId }} />
            </AdminOnly>
          }
        >
          {next.data && (
            <ButtonLink
              tone={BUTTON_TONES.primary}
              icon="play"
              {...watchLink({ media: next.data })}
            >
              {SHOW_COPY.play(code)}
            </ButtonLink>
          )}
          {firstSeason && marks.total > 0 && <PlayAllButton seasonId={firstSeason.id} />}
          {marks.total > 0 && (
            <ShuffleButton itemId={details.id} isWholeShow>
              {COMMON_COPY.shuffle}
            </ShuffleButton>
          )}
          <DownloadButton target={{ kind: DOWNLOAD_TARGET_KINDS.item, itemId: details.id }} />
          <MoreFromStudio details={details} />
          <SelectButton />
        </ItemHeader>

        {details.aiMatch && <AiMatchNote aiMatch={details.aiMatch} />}

        <AdminOnly>{editors.modal}</AdminOnly>

        <Summary tagline={details.tagline} summary={details.summary} />

        {seasons.length > 0 && (
          <ShowSeasons seasons={seasons} show={details} libraryId={libraryId} />
        )}

        <CastRow credits={details.credits} />
        <ReviewCards reviews={details.reviews} />
        <AlsoFromStudio details={details} />
        <TmdbCredit />

        <SelectionBar />

        <AdminOnly>
          {fixing && (
            <FixMatchDialog
              type={ITEM_TYPES.show}
              title={details.title}
              year={details.year}
              libraryId={libraryId}
              subject={{ kind: MATCH_SUBJECT_KINDS.item, id: details.id }}
              aiMatch={details.aiMatch}
              allowNone={false}
              match={(tmdbId) =>
                tmdbId == null
                  ? Promise.reject(new Error('Pick a show.'))
                  : api.setItemMatch({ itemId: details.id, tmdbId })
              }
              onMatched={(moved) => navigate(showPath(moved.id), { replace: true })}
              onClose={() => setFixing(false)}
            />
          )}
        </AdminOnly>
      </article>
    </SelectionScope>
  )
}

/**
 * `/shows/:id`: a show's backdrop, poster, creator, years, network, scores,
 * Play for the next episode and Shuffle for a random one, then its summary,
 * its seasons as a grid of posters or a table, its people and its reviews.
 */
export const ShowPage = () => {
  const page = useRouteItem(ITEM_TYPES.show)
  return (
    <RouteView
      page={page}
      noun={SHOW_COPY.noun}
      shape={<ItemHeaderSkeleton picture={PICTURE_SHAPES.poster} />}
    >
      {(details) => <ShowView details={details} />}
    </RouteView>
  )
}
