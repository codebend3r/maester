import { type SeasonEntry, seasonLabel, seasonPath } from '@raven/core'
import { PosterTitleCard } from '@/components/TitleCard/TitleCard'
import { SkeletonCard } from '@/components/Skeleton/Skeleton'
import { SEASON_GRID_COPY } from '@/components/SeasonGrid/copy'
import styles from '@/components/SeasonGrid/SeasonGrid.module.scss'
import { COMMON_COPY } from '@/lib/copy'
import { CARD_PICTURES } from '@/lib/cardPictures'
import { type Slotted, isWaitingSlot, slotEntryKey } from '@/lib/listingSlots'

type SeasonGridProps = { seasons: readonly Slotted<SeasonEntry>[] }

/**
 * A TV library's seasons as posters, each its show's, that open the season's
 * page: its name, then its show and how many of its episodes are on disk. A
 * season not read yet holds its place as a grey card.
 */
export const SeasonGrid = ({ seasons }: SeasonGridProps) => (
  <ul className={styles.grid} aria-label={SEASON_GRID_COPY.label}>
    {seasons.map((entry) =>
      isWaitingSlot(entry) ? (
        <SkeletonCard key={slotEntryKey(entry.at)} picture={CARD_PICTURES.poster} slot={entry} />
      ) : (
        <PosterTitleCard
          key={`${entry.show.id}-${entry.season}`}
          poster={entry.show}
          to={seasonPath({ showId: entry.show.id, season: entry.season })}
          title={seasonLabel(entry.season)}
          facts={[entry.show.title, COMMON_COPY.episodes(entry.episodes)]}
        />
      ),
    )}
  </ul>
)
