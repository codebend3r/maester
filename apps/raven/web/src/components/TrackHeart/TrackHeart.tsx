import type { Track } from '@raven/core'
import { useToasts } from '@raven/ui'
import { useTrackFavourite } from '@raven/ui/headless'
import { FavouriteButton } from '@/components/FavouriteButton/FavouriteButton'
import { TRACK_HEART_COPY } from '@/components/TrackHeart/copy'
import { api } from '@/lib/api'
import { COMMON_COPY } from '@/lib/copy'
import { ravenQueries } from '@/lib/queries'

const sayFailed = () => useToasts.getState().show(COMMON_COPY.favouriteFailed)

type TrackHeartProps = { track: Track }

type UseHeartProps = TrackHeartProps

// A track's favourite on the server in use, with a toast when changing it fails.
const useHeart = ({ track }: UseHeartProps) =>
  useTrackFavourite({ api, queries: ravenQueries, track, onFailure: sayFailed })

/**
 * The heart on a playing track: filled for a favourite on the server in use, and pressing it
 * marks or unmarks one, with a toast when that fails.
 */
export const TrackHeart = ({ track }: TrackHeartProps) => {
  const { isLiked, onToggle } = useHeart({ track })
  return <FavouriteButton isFavourite={isLiked} onToggle={onToggle} />
}

type RowHeartProps = TrackHeartProps

/**
 * The heart on a track's row in a list: the same favourite, with no plate under it, named for
 * its track and for what pressing it does, since a list holds one a row.
 */
export const RowHeart = ({ track }: RowHeartProps) => {
  const { isLiked, onToggle } = useHeart({ track })
  return (
    <FavouriteButton
      isFavourite={isLiked}
      onToggle={onToggle}
      label={isLiked ? TRACK_HEART_COPY.remove(track.title) : TRACK_HEART_COPY.add(track.title)}
      isBare
    />
  )
}
