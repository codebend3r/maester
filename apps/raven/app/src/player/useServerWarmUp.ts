import type { MediaItem } from '@raven/core'
import { useServerUnlock } from '@raven/native'
import { type WarmTarget, useWarmUp } from '@raven/ui/headless'
import { useQueryClient } from '@tanstack/react-query'
import { useMemo } from 'react'

import { downloadedVideoOf } from '@/downloads/downloadVisibility'
import { warmUpFor } from '@/player/warmUp'
import type { AppQueries } from '@/queries/useAppQueries'
import { useDownloads } from '@/stores/downloads'

// What Play readies for `media`, the spot it opens at included, as an item page's Play opens it; nothing for none.
type WarmedMedia = Pick<MediaItem, 'id' | 'position'> | null

export const warmTargetOf = (media: WarmedMedia): WarmTarget | null =>
  media === null ? null : { mediaId: media.id, at: media.position }

type UseServerWarmUpProps = {
  session: AppQueries
  // The video Play opens now and the spot it opens at; null while there is none.
  target: WarmTarget | null
}

/**
 * Readies the video Play would open on the server in use, once it has stood a moment, so the
 * press plays at once; a video downloaded to this device plays from it and is never readied.
 */
export const useServerWarmUp = ({ session, target }: UseServerWarmUpProps): void => {
  const client = useQueryClient()
  const isUnlocked = useServerUnlock({ serverId: session.server.id })
  const isDownloaded = useDownloads(
    (state) =>
      target !== null &&
      downloadedVideoOf({
        entries: state.entries,
        serverId: session.server.id,
        mediaId: target.mediaId,
        isUnlocked,
      }) !== null,
  )
  const warm = useMemo(() => warmUpFor({ session, client }), [session, client])
  useWarmUp({ target: isDownloaded ? null : target, warm })
}
