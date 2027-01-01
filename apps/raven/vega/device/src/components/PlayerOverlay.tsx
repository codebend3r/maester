import type { MediaItem } from '@raven/core'
import { useSkipIntro } from '@raven/ui/settings'
import { useQuery } from '@tanstack/react-query'

import { IntroPlate, UpNextPlate } from '@/components/PlayerOffers'
import { SeekOverlay } from '@/components/SeekOverlay'
import { useBackPress } from '@/navigation/useBackPress'
import { introOfferOf } from '@/player/introOffer'
import { usePlayhead } from '@/player/playhead'
import { type SeekableVideo, seekTo } from '@/player/remoteSeek'
import { useUpNext } from '@/player/upNext'
import { useRemoteSeek } from '@/player/useRemoteSeek'
import { queries, useFilm } from '@/queries/queries'

type PlayerOverlayProps = {
  media: MediaItem
  // The video, loaded and standing at its spot.
  video: SeekableVideo
  hasEnded: boolean
}

/**
 * Everything the player draws over a video that has loaded, and the remote over it: the foot
 * while it seeks, plays or pauses, Skip intro over the intro, and what plays next from the
 * credits on. While one of those two is offered Select takes it, the up next card's first, and
 * Back puts that card away; everything else the remote does goes on as ever. One mount is one
 * video, so what was skipped or put away stays so until the player moves on.
 */
export const PlayerOverlay = ({ media, video, hasEnded }: PlayerOverlayProps) => {
  const playhead = usePlayhead({ video, hasEnded })
  const markers = useQuery(queries.markersQuery(media.id)).data
  // Asked for once the video is open, so making them never holds its start back.
  const film = useFilm(media.id)
  const card = useUpNext({ media, playhead, credits: markers?.credits ?? null, hasEnded })
  const intro = introOfferOf(
    useSkipIntro({
      time: playhead.time,
      intro: markers?.intro ?? null,
      seek: (at) => seekTo({ video, at }),
    }),
  )
  const shown = useRemoteSeek({ video, onSelect: card?.playNow ?? intro?.onSelect ?? null })
  // Once the video has ended there are no credits left to watch, so Back leaves the player.
  useBackPress({ isActive: card !== null && !hasEnded, onBack: () => card?.dismiss() })
  return (
    <>
      {/* Read off the video, since the playhead is up to half a second behind a seek. */}
      {shown !== null && <SeekOverlay film={film} now={video.currentTime} shown={shown} />}
      {card !== null && <UpNextPlate card={card} />}
      {card === null && intro !== null && <IntroPlate offer={intro} />}
    </>
  )
}
