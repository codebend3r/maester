import type { ApiClient, ArtistDetails } from '@raven/core'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useMemo } from 'react'
import { ravenQueriesFor } from '@/query/ravenQueries'

type UseChooseArtistBackgroundProps = {
  api: ApiClient
  artistId: number
  // Called once the server has taken the choice, as the picker closes.
  onChosen: () => void
  onFailure: (error: unknown) => void
}

/**
 * Sets the artist's background to the option with a key, or to the default photo with null. The
 * page's artist is replaced by the answer, so the hero draws the new picture at once, and the
 * options are read again behind it.
 */
export const useChooseArtistBackground = ({
  api,
  artistId,
  onChosen,
  onFailure,
}: UseChooseArtistBackgroundProps) => {
  const queryClient = useQueryClient()
  const queries = useMemo(() => ravenQueriesFor(api), [api])
  return useMutation({
    mutationFn: (key: string | null) => api.setArtistBackground({ artistId, key }),
    onSuccess: (details: ArtistDetails) => {
      queryClient.setQueryData(queries.artistQuery(artistId).queryKey, details)
      queryClient
        .invalidateQueries({ queryKey: queries.artistBackgroundsQuery(artistId).queryKey })
        .catch(onFailure)
      onChosen()
    },
    onError: onFailure,
  })
}
