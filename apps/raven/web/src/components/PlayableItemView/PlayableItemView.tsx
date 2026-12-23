import { useQuery } from '@tanstack/react-query'
import {
  DOWNLOAD_TARGET_KINDS,
  HERO_PICK_KINDS,
  ITEM_TYPES,
  type ItemDetails,
  type Library,
  type MatchItemType,
  type MediaItem,
  type MediaTracks,
  TITLE_DISPLAYS,
  WATCHED_STATES,
  headerCredits,
  type HeaderCredit,
  episodeBackPath,
  episodeNumberTag,
  seasonPath,
  seasonTag,
  showPath,
  episodeFacts,
  formatDuration,
  inLibrary,
  itemPath,
  movieFacts,
  picturesIn,
  watchLink,
  ITEM_IMAGE_KINDS,
  libraryPath,
} from '@raven/core'
import { type ComponentType, type ReactNode, useId, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { UserRatingButton } from '@/components/UserRating/UserRatingButton'
import { USER_RATING_COPY } from '@/components/UserRating/copy'
import { AdminOnly } from '@/components/AdminOnly/AdminOnly'
import { BUTTON_TONES, ButtonLink } from '@raven/ui'
import type { BackFallback } from '@/components/BackButton/BackButton'
import { timeLeftOf, underWayOf } from '@/lib/underWay'
import { AiMatchNote } from '@/components/AiMatchNote/AiMatchNote'
import { CastRow } from '@/components/CastRow/CastRow'
import { DownloadButton } from '@/components/DownloadButton/DownloadButton'
import { FavouriteButton } from '@/components/FavouriteButton/FavouriteButton'
import { HeroToggle } from '@/components/HeroToggle/HeroToggle'
import { RefreshButton } from '@/components/RefreshButton/RefreshButton'
import {
  type HeaderBackdrop,
  ItemHeader,
  itemBackdrop,
  pictureBackdrop,
  PICTURE_SHAPES,
  ITEM_HEADER_VARIANTS,
} from '@/components/ItemHeader/ItemHeader'
import { MENU_PLACEMENTS, MENU_SCOPES, MediaMenu } from '@/components/MediaMenu/MediaMenu'
import { useItemEditors } from '@/components/ItemEditors/ItemEditors'
import { PlaybackNote } from '@/components/PlaybackNote/PlaybackNote'
import { EpisodeNeighbours } from '@/components/PlayableItemView/EpisodeNeighbours'
import { FileFacts } from '@/components/PlayableItemView/FileFacts'
import { SagaLink } from '@/components/SagaLink/SagaLink'
import { ReviewCards } from '@/components/ReviewCards/ReviewCards'
import { AlsoFromStudio, MoreFromStudio } from '@/components/StudioLinks/StudioLinks'
import { Summary } from '@/components/Summary/Summary'
import { TmdbCredit } from '@/components/TmdbCredit/TmdbCredit'
import { Versions } from '@/components/Versions/Versions'
import { WatchedToggle } from '@/components/WatchedToggle/WatchedToggle'
import { WATCHED_VALUES } from '@raven/ui/headless'
import { api } from '@/lib/api'
import { type ItemPicture, itemPicture, pictureOrFrame } from '@/lib/itemPicture'
import { displaySettingsQuery, itemQuery, librariesQuery, tracksQuery } from '@/lib/queries'
import { useWatchWarmUp } from '@/lib/warmUp'
import { useMediaMutations } from '@/lib/useMediaMutations'
import { PLAYABLE_ITEM_VIEW_COPY } from '@/components/PlayableItemView/copy'
import styles from '@/components/PlayableItemView/PlayableItemView.module.scss'
import { COMMON_COPY } from '@/lib/copy'

type Facts = { details: ItemDetails; primary: MediaItem }

// What a page's header shows of its pictures, as its config draws them.
type HeaderPictures = Pick<Parameters<typeof ItemHeader>[0], 'picture' | 'backdrop' | 'variant'>

type HeaderPicturesProps = {
  details: ItemDetails
  // The episode's still, else the file's frame grab.
  still: ItemPicture
  // The show's backdrop under an episode, the still standing in for none.
  episodeBackdrop: HeaderBackdrop | null
  play: NonNullable<HeaderPictures['picture']>['play']
  // How far through the video the viewer is, 0 to 1, and whether it is watched: both drawn on the picture.
  progress: number
  isWatched: boolean
}

type BackProps = Facts & { libraries: readonly Library[] }

type SagaSlotProps = { itemId: number; libraryId: number }

type ReviewsSlotProps = { reviews: ItemDetails['reviews'] }

// What a page leaves out where the other kind shows something.
const Nothing = () => null

// How a movie's page and an episode's page differ; everything else they share.
type PlayableConfig = {
  matchType: MatchItemType
  back: (facts: BackProps) => BackFallback
  // The library linked above the title, where the way back does not already name it.
  library: (back: BackFallback) => BackFallback | undefined
  // The small line over the title: an episode's show and number.
  eyebrow: (props: EyebrowProps) => ReactNode[]
  // Who made it, under the title: a movie's director and writer.
  credits: (details: ItemDetails) => HeaderCredit[]
  facts: (facts: Facts) => string[]
  tagline: (details: ItemDetails) => string | null
  contentRating: (details: ItemDetails) => string | null
  // A movie has a poster and a backdrop; an episode its still under its show's backdrop.
  pictures: (props: HeaderPicturesProps) => HeaderPictures
  // Whether the page offers Edit images and Edit metadata, once the admin lock is off.
  editable: boolean
  // What follows the header: the file's facts, with the episodes either side for an episode.
  About: ComponentType<AboutProps>
  // The saga a movie is in, linked under the header.
  Saga: ComponentType<SagaSlotProps>
  Reviews: ComponentType<ReviewsSlotProps>
  castTitle: string | undefined
}

// A title's details, and the library its page shows it as, whose show and season pages its links stay in.
type EyebrowProps = { details: ItemDetails; libraryId: number }

/**
 * An episode's line over its title, "Lucky · S01 · E01": its show and its
 * season, each a link to that page, then its number. A part the episode does
 * not know is left out.
 */
const episodeEyebrow = ({ details, libraryId }: EyebrowProps): ReactNode[] => {
  const { show, season, episode } = details
  return [
    show && (
      <Link
        key="show"
        to={inLibrary({ page: showPath(show.id), libraryId })}
        className={styles.eyebrowLink}
      >
        {show.title}
      </Link>
    ),
    show && season != null && (
      <Link
        key="season"
        to={inLibrary({ page: seasonPath({ showId: show.id, season }), libraryId })}
        className={styles.eyebrowLink}
        aria-label={PLAYABLE_ITEM_VIEW_COPY.season(season)}
      >
        {seasonTag(season)}
      </Link>
    ),
    !show && season != null && seasonTag(season),
    episode != null && episodeNumberTag(episode),
  ].filter((part) => !!part)
}

type AboutProps = {
  details: ItemDetails
  primary: MediaItem
  tracks: MediaTracks | undefined
  tagline: string | null
  hasSummary: boolean
}

type AboutWithNeighboursProps = AboutProps

// An episode's summary over its file's facts beside the episodes either side.
const AboutWithNeighbours = ({ details, primary, tracks }: AboutWithNeighboursProps) => (
  <>
    <Summary tagline={null} summary={details.summary} />
    <div className={`${styles.about} ${styles.besides}`}>
      <FileFacts media={primary} tracks={tracks} className={styles.main} />
      <EpisodeNeighbours episode={details} libraryId={primary.libraryId} className={styles.aside} />
    </div>
  </>
)

type AboutAloneProps = AboutProps

// A movie's tagline and summary beside its file's facts, or the facts alone.
const AboutAlone = ({ details, primary, tracks, tagline, hasSummary }: AboutAloneProps) => (
  <div className={hasSummary ? `${styles.about} ${styles.besides}` : styles.about}>
    <Summary tagline={tagline} summary={details.summary} className={styles.main} />
    <FileFacts media={primary} tracks={tracks} className={hasSummary ? styles.aside : undefined} />
  </div>
)

const PLAYABLE = {
  [ITEM_TYPES.movie]: {
    matchType: ITEM_TYPES.movie,
    back: ({ primary, libraries }) => ({
      to: libraryPath(primary.libraryId),
      label: libraries.find((entry) => entry.id === primary.libraryId)?.name ?? COMMON_COPY.library,
    }),
    library: (back) => back,
    eyebrow: () => [],
    credits: headerCredits,
    facts: movieFacts,
    tagline: (details) => details.tagline,
    contentRating: (details) => details.contentRating,
    pictures: ({ details, play, progress, isWatched }) => ({
      picture: {
        progress,
        isWatched,
        shape: PICTURE_SHAPES.poster,
        ...itemPicture({
          id: details.id,
          kind: ITEM_IMAGE_KINDS.poster,
          version: details.posterVersion,
        }),
        play,
      },
      backdrop: itemBackdrop({ id: details.id, version: details.backdropVersion }),
      variant: ITEM_HEADER_VARIANTS.pulledUp,
    }),
    editable: true,
    About: AboutAlone,
    Saga: SagaLink,
    Reviews: ReviewCards,
    castTitle: undefined,
  },
  [ITEM_TYPES.episode]: {
    matchType: ITEM_TYPES.show,
    back: ({ details, primary }) => ({
      to: episodeBackPath({ item: details, libraryId: primary.libraryId }),
      label: details.show?.title ?? COMMON_COPY.library,
    }),
    library: () => undefined,
    eyebrow: episodeEyebrow,
    credits: () => [],
    facts: episodeFacts,
    tagline: () => null,
    contentRating: () => null,
    pictures: ({ still, episodeBackdrop, play, progress, isWatched }) => ({
      picture: { shape: PICTURE_SHAPES.still, ...still, play, progress, isWatched },
      backdrop: episodeBackdrop,
      variant: ITEM_HEADER_VARIANTS.standard,
    }),
    editable: false,
    About: AboutWithNeighbours,
    Saga: Nothing,
    Reviews: Nothing,
    castTitle: PLAYABLE_ITEM_VIEW_COPY.guestStars,
  },
} as const satisfies Record<typeof ITEM_TYPES.movie | typeof ITEM_TYPES.episode, PlayableConfig>

// The cover a split movie's card shows of its own, which its file carries; nothing for the title's own card.
const cardCoverOf = (primary: MediaItem): Pick<ItemDetails, 'posterVersion'> | null => {
  const posterVersion = primary.item?.posterVersion ?? null
  if (primary.card === null || posterVersion === null) return null
  return { posterVersion }
}

type PlayableItemViewProps = {
  kind: keyof typeof PLAYABLE
  // The item with every file this browser may see, in any library.
  details: ItemDetails
  // The files on the one card, in the one library, the page is for.
  versions: MediaItem[]
  // The item's files in that library, on every card.
  everyCard: MediaItem[]
  primary: MediaItem
}

/**
 * A movie's or an episode's page once the item, the library's files it
 * shows and the version Play starts are known: the header with Play (or
 * Resume, with Play from the beginning beside it), Download, favourite and
 * Watched, how much of a video under way is left, and with the admin lock off the editors and the
 * file's menu (its picture plays too), whether this browser cannot play
 * that version, then the summary beside the file's facts, its versions, an
 * episode's neighbours, the people, a movie's reviews and TMDB's credit.
 * The pictures are the library's, which Edit images chooses for it alone.
 */
export const PlayableItemView = ({
  kind,
  details: item,
  versions,
  everyCard,
  primary,
}: PlayableItemViewProps) => {
  // Each library holding the item can choose its own pictures, and a split movie's card its own cover.
  const details = {
    ...picturesIn({ details: item, libraryId: primary.libraryId }),
    ...cardCoverOf(primary),
    versions,
  }
  const config: PlayableConfig = PLAYABLE[kind]
  const titleId = useId()
  const navigate = useNavigate()
  const [menuOpen, setMenuOpen] = useState(false)
  const { favourite, watched } = useMediaMutations({ media: primary })
  const libraries = useQuery(librariesQuery)
  const tracks = useQuery(tracksQuery(primary.id))
  useWatchWarmUp(primary.id)
  // The neighbours read the show too, so the backdrop costs no request of its own.
  const show = useQuery(itemQuery(item.show?.id ?? null))
  // A logo until Settings says to spell titles out, as a fresh install does.
  const showsLogo = (useQuery(displaySettingsQuery).data?.titles ?? null) !== TITLE_DISPLAYS.text
  const known = libraries.data ?? []
  const editors = useItemEditors({
    images: { details: item, libraries: known, libraryId: primary.libraryId, card: primary },
    metadata: { details, everyCard, itemKind: ITEM_TYPES.movie },
  })
  const back = config.back({ details, primary, libraries: known })
  const tagline = config.tagline(details)
  const play = watchLink({ media: primary })
  const fromStart = watchLink({ media: primary, isFromStart: true })
  const isStarted = primary.position > 0
  const resumeAt = formatDuration(primary.position)
  // Resume shows only its spot, "0:19"; its name says what it does.
  const playLabel = isStarted ? PLAYABLE_ITEM_VIEW_COPY.resumeFrom(resumeAt) : COMMON_COPY.play
  const playText = isStarted ? resumeAt : COMMON_COPY.play
  const playPicture = { ...play, label: PLAYABLE_ITEM_VIEW_COPY.playTitle(details.title) }
  const still = pictureOrFrame({
    picture: itemPicture({
      id: details.id,
      kind: ITEM_IMAGE_KINDS.still,
      version: details.backdropVersion,
    }),
    media: primary,
  })
  const showBackdrop = show.data
    ? itemBackdrop({
        id: show.data.id,
        version: picturesIn({ details: show.data, libraryId: primary.libraryId }).backdropVersion,
      })
    : null
  // The still stands in only for a show with no backdrop, not while the show is read.
  const episodeBackdrop =
    item.show && show.isPending ? null : (showBackdrop ?? pictureBackdrop(still))
  const hasSummary = !!tagline || !!details.summary
  const underWay = underWayOf(primary)
  const timeLeft = timeLeftOf(primary)
  const { About, Saga, Reviews } = config

  return (
    <article className={styles.page} aria-labelledby={titleId}>
      <ItemHeader
        back={back}
        library={config.library(back)}
        titleId={titleId}
        eyebrow={config.eyebrow({ details, libraryId: primary.libraryId })}
        title={details.title}
        byline={null}
        credits={config.credits(details)}
        contentRating={config.contentRating(details)}
        facts={config.facts({ details, primary })}
        ratings={details.ratings}
        logo={showsLogo ? api.logoUrl({ id: details.id, version: details.logoVersion }) : null}
        {...config.pictures({
          details,
          still,
          episodeBackdrop,
          play: playPicture,
          progress: underWay,
          isWatched: primary.watched,
        })}
        status={[
          {
            caption: USER_RATING_COPY.caption,
            control: <UserRatingButton item={details} isCompact />,
          },
          {
            caption: COMMON_COPY.watched,
            control: (
              <WatchedToggle
                state={primary.watched ? WATCHED_STATES.watched : WATCHED_STATES.unwatched}
                onToggle={() => watched.mutate(!primary.watched)}
                values={WATCHED_VALUES.single}
                progress={underWay}
              />
            ),
          },
          {
            caption: COMMON_COPY.favourite,
            control: (
              <FavouriteButton isFavourite={primary.favourite} onToggle={favourite.mutate} />
            ),
          },
        ]}
        manage={
          <AdminOnly>
            {config.editable && editors.buttons}
            {details.type === ITEM_TYPES.movie && <RefreshButton itemId={details.id} />}
            {details.type === ITEM_TYPES.movie && (
              <HeroToggle
                pick={{
                  kind: HERO_PICK_KINDS.item,
                  id: details.id,
                  mediaId: primary.id,
                  libraryId: primary.libraryId,
                }}
              />
            )}
          </AdminOnly>
        }
      >
        <ButtonLink
          tone={BUTTON_TONES.primary}
          icon="play"
          to={play.to}
          state={play.state}
          aria-label={playLabel}
          data-phone-icon-only={!isStarted || undefined}
        >
          {playText}
        </ButtonLink>
        {isStarted && (
          <ButtonLink
            icon="reset"
            to={fromStart.to}
            state={fromStart.state}
            aria-label={PLAYABLE_ITEM_VIEW_COPY.fromStart}
          />
        )}
        <DownloadButton
          target={{ kind: DOWNLOAD_TARGET_KINDS.media, mediaId: primary.id }}
          isDolbyVisionOnly={primary.isDolbyVisionOnly}
        />
        <MoreFromStudio details={details} />
        <AdminOnly>
          {/* Without its download, favourite and watched, which the page has beside it, all the menu holds needs the admin lock off. */}
          <MediaMenu
            media={primary}
            open={menuOpen}
            onOpenChange={setMenuOpen}
            placement={MENU_PLACEMENTS.inline}
            scope={MENU_SCOPES.manage}
            matchType={config.matchType}
            aiMatch={details.aiMatch}
            onMatched={(updated) => {
              const page = updated.item ? itemPath(updated.item) : null
              navigate(
                page == null
                  ? libraryPath(updated.libraryId)
                  : inLibrary({ page, libraryId: updated.libraryId }),
                { replace: true },
              )
            }}
            // A title with other versions stays, and the delete already reads its page again.
            onDeleted={() => {
              if (details.versions.length <= 1) navigate(back.to)
            }}
          />
        </AdminOnly>
        {timeLeft && <span className={styles.left}>{timeLeft}</span>}
      </ItemHeader>

      <PlaybackNote media={primary} />

      {details.aiMatch && <AiMatchNote aiMatch={details.aiMatch} />}

      <Saga itemId={details.id} libraryId={primary.libraryId} />

      <AdminOnly>{config.editable && editors.modal}</AdminOnly>

      <About
        details={details}
        primary={primary}
        tracks={tracks.data}
        tagline={tagline}
        hasSummary={hasSummary}
      />

      <Versions versions={details.versions} libraries={known} />
      <CastRow credits={details.credits} title={config.castTitle} />
      <Reviews reviews={details.reviews} />
      <AlsoFromStudio details={details} />
      <TmdbCredit />
    </article>
  )
}
