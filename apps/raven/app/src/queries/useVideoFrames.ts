import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'

import type { PlayerFrames } from '@/layouts/playerKit'
import type { AppQueries } from '@/queries/useAppQueries'
import { usePictures } from '@/queries/usePictures'

type UseVideoFramesProps = {
  // The video whose frames to have made and shown; null asks for none.
  mediaId: number | null
  session: AppQueries
}

/**
 * A video's small frames for the film strip, each a picture the server's headers open. Asking has
 * the server make them, so only a video being watched is asked about. Null until some are ready, as
 * always from a server that makes none.
 */
export const useVideoFrames = ({ mediaId, session }: UseVideoFramesProps): PlayerFrames | null => {
  const frames = useQuery(session.queries.videoFramesQuery(mediaId)).data ?? null
  const pictures = usePictures(session)
  return useMemo(() => {
    if (mediaId === null || pictures === null || !frames || frames.step === null) return null
    const { api, headersFor } = pictures
    return {
      frames,
      pictureOf: (index) => {
        const uri = api.videoFrameUrl({ id: mediaId, version: frames.version, index })
        return { uri, headers: headersFor(uri) }
      },
    }
  }, [mediaId, frames, pictures])
}
