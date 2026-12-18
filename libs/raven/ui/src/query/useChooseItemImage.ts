import {
  type ApiClient,
  type ChoosableImageKind,
  IMAGE_SOURCES,
  type ImageChoice,
  type ImageOption,
  type ItemDetails,
} from '@raven/core'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useMemo } from 'react'
import { EDITED_PARTS, afterItemEdited } from '@/query/invalidate'
import { ravenQueriesFor } from '@/query/ravenQueries'

type UseChooseItemImageProps = {
  api: ApiClient
  itemId: number
  // The library whose cards show the choice; every other library keeps its own.
  libraryId: number
  // A file on the split card whose poster is chosen; undefined for the title's pictures.
  file: number | undefined
  onFailure: (error: unknown) => void
}

// One choice Edit images makes: which kind of picture, and the option picked for it.
type ItemImagePick = { kind: ChoosableImageKind; option: ImageOption }

// What the server is asked to show for a picked option: the file beside the media, or TMDB's by its path.
export const imageChoiceOf = (option: ImageOption): ImageChoice =>
  option.source === IMAGE_SOURCES.local
    ? { source: IMAGE_SOURCES.local }
    : { source: IMAGE_SOURCES.tmdb, ref: option.ref }

/**
 * Edit images' choice, as the web's editor makes it: the option picked becomes the one library's
 * poster, backdrop or logo at once. The item's page takes the server's answer, and the options,
 * the listings and a season's show read again behind it, as `afterItemEdited` says.
 */
export const useChooseItemImage = ({
  api,
  itemId,
  libraryId,
  file,
  onFailure,
}: UseChooseItemImageProps) => {
  const queryClient = useQueryClient()
  const queries = useMemo(() => ravenQueriesFor(api), [api])
  return useMutation({
    mutationFn: ({ kind, option }: ItemImagePick) =>
      api.chooseItemImage({
        id: itemId,
        kind,
        libraryId,
        file,
        choice: imageChoiceOf(option),
      }),
    onSuccess: (updated: ItemDetails) => {
      afterItemEdited({ queryClient, queries, updated, part: EDITED_PARTS.images }).catch(onFailure)
    },
    onError: onFailure,
  })
}
