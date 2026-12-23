import {
  type MediaSort,
  RATING_SOURCES,
  type RatingSource,
  type ShowEntry,
  WATCHED_STATES,
  episodeCode,
  showEntryKey,
  showCountFacts,
  showSortFact,
  showYears,
  watchedStateOf,
  watchPageOf,
  showEntryPath,
} from '@raven/core'
import { Icon } from '@raven/ui'
import { ScoreFact } from '@/components/RatingPanel/RatingPanel'
import { CardLink } from '@/components/CardLink/CardLink'
import { PosterOverlay } from '@/components/PosterOverlay/PosterOverlay'
import { ItemPoster } from '@/components/PosterImage/PosterImage'
import { SelectCheckbox } from '@/components/SelectCheckbox/SelectCheckbox'
import { Bone } from '@/components/Skeleton/Skeleton'
import { WatchedCount, WatchedCountWords } from '@/components/WatchedCount/WatchedCount'
import { POSTER_SIZES, type PosterSizes, posterSources } from '@/lib/posters'
import { useSelectable } from '@/lib/useSelectable'
import { ViewportImage } from '@/components/ViewportImage/ViewportImage'
import { SHOW_CARD_COPY } from '@/components/ShowCard/copy'
import {
  type Slotted,
  type WaitingSlot,
  isWaitingSlot,
  slotEntryKey,
  slotProps,
} from '@/lib/listingSlots'
import { ScoreRing } from '@/components/ScoreRing/ScoreRing'
import type { FromStudioState } from '@/lib/studioVisit'
import styles from '@/components/ShowCard/ShowCard.module.scss'
import { COMMON_COPY } from '@/lib/copy'
import { useDrawnFirst } from '@/lib/useDrawnFirst'
import { useScreenfulCount } from '@/lib/useScreenfulCount'

type UseShowCardProps = {
  entry: ShowEntry
  sort: MediaSort | undefined
}

/**
 * What both shapes of a show's card share: its selection, its facts and score,
 * and how its next episode's play button is named.
 */
const useShowCard = ({ entry, sort }: UseShowCardProps) => {
  const { show, next } = entry
  const select = useSelectable({ key: showEntryKey(show), title: show.title })
  const code = next?.item ? episodeCode(next.item) : null
  return {
    select,
    code,
    sorted: sort ? showSortFact({ entry, sort }) : null,
    years: showYears({ year: show.year, endedYear: entry.endedYear }),
    facts: showCountFacts(entry),
    playLabel: code
      ? SHOW_CARD_COPY.playEpisode({ title: show.title, code })
      : SHOW_CARD_COPY.playShow(show.title),
  }
}

type ShowFactsProps = {
  entry: ShowEntry
  facts: string[]
  // Whose score the facts show; none when null.
  ratingsSource: RatingSource | null
  className: string
}

// The facts under a show's title, a dot apart, with its score and the words of its count.
const ShowFacts = ({ entry, facts, ratingsSource, className }: ShowFactsProps) => (
  <span className={className}>
    {facts.map((fact) => (
      <span key={fact} className={styles.fact}>
        {fact}
      </span>
    ))}
    {ratingsSource && (
      <ScoreFact ratings={entry.show.ratings} source={ratingsSource} className={styles.fact} />
    )}
    <WatchedCountWords watched={entry.watchedEpisodes} total={entry.episodes} />
  </span>
)

type ShowCardProps = {
  entry: ShowEntry
  ratingsSource?: RatingSource
  // The order the listing is in, whose value the card shows.
  sort?: MediaSort
  // How wide the list holding the card shows its poster.
  sizes: PosterSizes
  // The studio whose page the card is on, which the show's page then leads back to; left out anywhere else.
  pageState?: FromStudioState
}

/**
 * A show as a poster, its title, years and episode count beneath, as a row
 * on the home page lays it out. The card opens the show's page; its play
 * button starts the first episode not yet watched, carrying the file along
 * so the player starts at once. Sorted by when shows were added, it says
 * when the newest episode came.
 */
export const ShowCard = ({
  entry,
  ratingsSource = RATING_SOURCES.tmdb,
  sort,
  sizes,
  pageState,
}: ShowCardProps) => {
  const { show, next } = entry
  const card = useShowCard({ entry, sort })

  return (
    <li className={styles.card} data-entry={showEntryKey(show)} {...card.select.rootProps}>
      <div className={styles.poster}>
        <CardLink
          to={showEntryPath(entry)}
          state={pageState}
          className={styles.picture}
          tabIndex={-1}
          aria-hidden="true"
        >
          <span className={styles.frame}>
            <ItemPoster item={show} sizes={sizes} />
            <ScoreRing ratings={show.ratings} />
            <span className={styles.marks}>
              <WatchedCount decorative watched={entry.watchedEpisodes} total={entry.episodes} />
            </span>
          </span>
        </CardLink>
        <SelectCheckbox select={card.select} className={styles.select} />
        {next && (
          <PosterOverlay
            media={next}
            play={
              card.select.selecting
                ? null
                : { to: watchPageOf(next.id), state: { media: next }, label: card.playLabel }
            }
          />
        )}
      </div>
      <div className={styles.words}>
        <CardLink
          to={showEntryPath(entry)}
          state={pageState}
          className={styles.title}
          tabIndex={card.select.linkTabIndex}
        >
          {show.title}
        </CardLink>
        {card.sorted && <span className={styles.sorted}>{card.sorted}</span>}
        <ShowFacts
          entry={entry}
          facts={[card.years, ...card.facts].filter((fact): fact is string => fact != null)}
          ratingsSource={ratingsSource}
          className={styles.facts}
        />
      </div>
    </li>
  )
}

type WideShowCardProps = {
  entry: ShowEntry
  // The order the listing is in, whose value the card shows.
  sort?: MediaSort
  // A line about the show under its title, as the list holding it says it, in place of the sorted value.
  note?: string | null
}

/**
 * A show as a wide card, its poster beside its title, years and episodes,
 * on a ground washed toward the poster's own colours. Below them, the next
 * episode to play, or that every one is watched. The card opens the show's
 * page and its play button starts that episode at once. The wash is the
 * poster again, blurred: the same file, so nothing more is fetched.
 */
const WideShowCard = ({ entry, sort, note = null }: WideShowCardProps) => {
  const { show, next } = entry
  const card = useShowCard({ entry, sort })
  const wash = posterSources({ item: show, sizes: POSTER_SIZES.showCard })
  const isWatched =
    watchedStateOf({ watched: entry.watchedEpisodes, total: entry.episodes }) ===
    WATCHED_STATES.watched
  const nextLabel = [card.code, next?.item?.title].filter(Boolean).join(COMMON_COPY.separator)
  // The list's own line stands in the sorted value's place.
  const line = note ?? card.sorted

  return (
    <li className={styles.wide} data-entry={showEntryKey(show)} {...card.select.rootProps}>
      <CardLink
        to={showEntryPath(entry)}
        className={styles.widePicture}
        tabIndex={-1}
        aria-hidden="true"
      >
        <span className={styles.wideFrame}>
          <ItemPoster item={show} sizes={POSTER_SIZES.showCard} />
          <ScoreRing ratings={show.ratings} />
          {!isWatched && (
            <span className={styles.wideMarks}>
              <WatchedCount decorative watched={entry.watchedEpisodes} total={entry.episodes} />
            </span>
          )}
        </span>
      </CardLink>
      <SelectCheckbox select={card.select} className={styles.wideSelect} />
      <div className={styles.body}>
        <CardLink
          to={showEntryPath(entry)}
          className={styles.wideTitle}
          tabIndex={card.select.linkTabIndex}
        >
          {show.title}
        </CardLink>
        {line && <span className={styles.wideSorted}>{line}</span>}
        <ShowFacts
          entry={entry}
          facts={card.facts}
          ratingsSource={null}
          className={styles.wideFacts}
        />
        {next && !card.select.selecting && (
          <CardLink
            to={watchPageOf(next.id)}
            state={{ media: next }}
            className={styles.next}
            aria-label={card.playLabel}
          >
            <Icon name="play" size={14} />
            <span className={styles.nextLabel}>{nextLabel || COMMON_COPY.play}</span>
          </CardLink>
        )}
        {!next && isWatched && (
          <span className={styles.done} aria-hidden="true">
            <Icon name="check" size={16} />
            {SHOW_CARD_COPY.allWatched}
          </span>
        )}
      </div>
      {wash && (
        <ViewportImage
          className={styles.wash}
          src={wash.src}
          srcSet={wash.srcSet}
          sizes={wash.sizes}
          alt=""
        />
      )}
    </li>
  )
}

type ShowGridProps = {
  // The shows, or the places of those not read yet, which stand in as cards on their way.
  shows: readonly Slotted<ShowEntry>[]
  sort?: MediaSort
  // The line under each show's title, if the list has one to say.
  note?: (entry: ShowEntry) => string | null
}

// The grid a TV library lays its shows out in, each a wide card.
export const ShowGrid = ({ shows, sort, note }: ShowGridProps) => {
  const drawn = useDrawnFirst({ items: shows })
  return (
    <ul className={styles.grid}>
      {drawn.map((entry) =>
        isWaitingSlot(entry) ? (
          <WideShowSkeleton key={slotEntryKey(entry.at)} slot={entry} />
        ) : (
          <WideShowCard
            key={entry.show.id}
            entry={entry}
            sort={sort}
            note={note?.(entry) ?? null}
          />
        ),
      )}
    </ul>
  )
}

type WideShowSkeletonProps = {
  // The place in a listing it stands in for, whose page reads once it nears the screen.
  slot?: WaitingSlot
}

// A wide show card on its way: its poster's place, a line for its title and one for its facts.
const WideShowSkeleton = ({ slot }: WideShowSkeletonProps) => (
  <li className={styles.wide} {...slotProps(slot)}>
    <span className={styles.widePicture}>
      <span className={styles.wideFrame}>
        <Bone shape="fill" />
      </span>
    </span>
    <span className={styles.body}>
      <Bone shape="heading" width="most" />
      <Bone shape="small" width="half" />
    </span>
  </li>
)

type ShowGridSkeletonProps = { count?: number }

// The show grid while its shows are on their way, as wide cards of stand-ins down to the window's bottom.
export const ShowGridSkeleton = ({ count = 6 }: ShowGridSkeletonProps) => {
  const { holdList, count: screenful } = useScreenfulCount({ fallback: count })
  return (
    <ul ref={holdList} className={styles.grid}>
      {Array.from({ length: screenful }, (_, index) => (
        <WideShowSkeleton key={index} />
      ))}
    </ul>
  )
}
