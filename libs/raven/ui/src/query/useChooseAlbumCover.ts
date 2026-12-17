import type { AlbumDetails, ApiClient } from '@raven/core'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useMemo } from 'react'
import { afterAlbumCover } from '@/query/invalidate'
import { ravenQueriesFor } from '@/query/ravenQueries'

type UseChooseAlbumCoverProps = {
  api: ApiClient
  albumId: number
  // Called once the server has taken the choice, as the picker closes.
  onChosen: () => void
  onFailure: (error: unknown) => void
}

/**
 * Sets the album's cover to the option with a key, or to the best automatic cover with null. The
 * page's album is replaced by the answer, so it draws the new cover at once, and every listing
 * that carries the cover's version is read again behind it, the options among them.
 */
export const useChooseAlbumCover = ({
  api,
  albumId,
  onChosen,
  onFailure,
}: UseChooseAlbumCoverProps) => {
  const queryClient = useQueryClient()
  const queries = useMemo(() => ravenQueriesFor(api), [api])
  return useMutation({
    mutationFn: (key: string | null) => api.setAlbumCover({ albumId, key }),
    onSuccess: (updated: AlbumDetails) => {
      afterAlbumCover({ queryClient, queries, updated }).catch(onFailure)
      onChosen()
    },
    onError: onFailure,
  })
}
